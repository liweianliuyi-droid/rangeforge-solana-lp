import type { DexPoolSnapshot, HistoricalCandle } from "./marketData";

export interface LpRangeConfig {
  capitalUsd: number;
  rangeHalfWidthPct: number; // e.g. 15 means [-15%, +15%] around entry spot
  feeTierPct: number; // e.g. 0.25 means 0.25% LP fee
  rebalanceSwapFeePct: number; // e.g. 0.30% DEX fee when rebalancing
}

export interface ClmmDepositPlan {
  spotPrice: number;
  lowerPrice: number;
  upperPrice: number;
  capitalEfficiencyMultiplier: number;
  baseWeightPct: number;
  quoteWeightPct: number;
  baseTokenUnits: number;
  quoteUsdAmount: number;
}

export interface PayoffCurvePoint {
  priceRatioPct: number; // -60% to +100%
  simulatedPrice: number;
  lpValueUsd: number;
  hodlValueUsd: number;
  impermanentLossUsd: number;
  impermanentLossPct: number;
  inRange: boolean;
}

export interface BacktestStepPoint {
  timestamp: number;
  priceUsd: number;
  hodlEquityUsd: number;
  passiveClmmNetUsd: number;
  passiveGrossFeesUsd: number;
  passiveIlUsd: number;
  autoRecenterNetUsd: number;
  autoRecenterDragUsd: number;
  momentumRuleNetUsd: number;
  inInitialRange: boolean;
}

export interface StrategySummary {
  id: "passive_clmm" | "auto_recenter" | "ema_momentum" | "hodl_benchmark";
  name: string;
  subtitle: string;
  finalEquityUsd: number;
  netReturnUsd: number;
  netReturnPct: number;
  grossFeeIncomeUsd: number;
  impermanentLossUsd: number;
  slippageAndFeeDragUsd: number;
  maxDrawdownPct: number;
  timeInRangePct: number | null;
  eventCount: number; // Rebalances or trades executed
  annualizedNetAprPct: number;
}

export interface VenueComparisonRow {
  poolAddress: string;
  name: string;
  dexId: string;
  feeTierPct: number;
  reserveUsd: number;
  volume24hUsd: number;
  volToReserveRatio: number;
  estimatedFullRangeFeeAprPct: number;
  estimatedConcentratedFeeAprPct: number;
  swap5kSlippagePct: number;
  verdictTag: "OPTIMAL_YIELD_DEPTH" | "HIGH_TURNOVER_THIN" | "DEEP_LOW_YIELD" | "FRAGMENTED";
}

export interface FullQuantReport {
  depositPlan: ClmmDepositPlan;
  payoffCurve: PayoffCurvePoint[];
  timeline: BacktestStepPoint[];
  strategies: StrategySummary[];
  venueComparison: VenueComparisonRow[];
  riskMetrics: {
    realizedVolatilityAnnualPct: number;
    periodPriceChangePct: number;
    periodHours: number;
    totalSampledVolumeUsd: number;
    breakevenDaysFor15PctMove: number | null;
    survivorshipWarning: string | null;
  };
  assumptions: {
    feeTierPct: number;
    rebalanceSwapFeePct: number;
    ammSlippageModel: string;
    candleResolution: string;
    candleCount: number;
  };
}

/**
 * Exact Uniswap v3 / Orca Whirlpool / Raydium CLMM Concentrated Liquidity Math
 */
export function computeClmmDeposit(
  spotPrice: number,
  capitalUsd: number,
  rangeHalfWidthPct: number
): ClmmDepositPlan {
  const p0 = Math.max(1e-12, spotPrice);
  const w = Math.min(0.85, Math.max(0.02, rangeHalfWidthPct / 100));
  const pa = p0 * (1 - w);
  const pb = p0 * (1 + w);

  const sqrtP0 = Math.sqrt(p0);
  const sqrtPa = Math.sqrt(pa);
  const sqrtPb = Math.sqrt(pb);

  // Per 1 unit of virtual liquidity L:
  const xPerL = 1 / sqrtP0 - 1 / sqrtPb;
  const yPerL = sqrtP0 - sqrtPa;
  const usdPerL = xPerL * p0 + yPerL;

  const L = usdPerL > 0 ? capitalUsd / usdPerL : 0;
  const baseTokenUnits = L * xPerL;
  const quoteUsdAmount = L * yPerL;

  const baseUsd = baseTokenUnits * p0;
  const baseWeightPct = capitalUsd > 0 ? (baseUsd / capitalUsd) * 100 : 50;
  const quoteWeightPct = 100 - baseWeightPct;

  // Capital efficiency vs full-range x*y=k pool: 1 / (1 - (Pa/Pb)^0.25)
  const ratioQuarter = Math.pow(pa / pb, 0.25);
  const efficiency = Math.min(25, Math.max(1, 1 / Math.max(0.04, 1 - ratioQuarter)));

  return {
    spotPrice: p0,
    lowerPrice: pa,
    upperPrice: pb,
    capitalEfficiencyMultiplier: Math.round(efficiency * 100) / 100,
    baseWeightPct: Math.round(baseWeightPct * 10) / 10,
    quoteWeightPct: Math.round(quoteWeightPct * 10) / 10,
    baseTokenUnits,
    quoteUsdAmount,
  };
}

export function evaluateClmmPositionAtPrice(params: {
  entryPrice: number;
  lowerPrice: number;
  upperPrice: number;
  capitalUsd: number;
  targetPrice: number;
}): { lpValueUsd: number; hodlValueUsd: number; ilUsd: number; ilPct: number; inRange: boolean } {
  const { entryPrice, lowerPrice, upperPrice, capitalUsd, targetPrice } = params;
  const sqrtP0 = Math.sqrt(entryPrice);
  const sqrtPa = Math.sqrt(lowerPrice);
  const sqrtPb = Math.sqrt(upperPrice);

  const xPerL = 1 / sqrtP0 - 1 / sqrtPb;
  const yPerL = sqrtP0 - sqrtPa;
  const usdPerL = xPerL * entryPrice + yPerL;
  const L = usdPerL > 0 ? capitalUsd / usdPerL : 0;

  const x0 = L * xPerL;
  const y0 = L * yPerL;
  const hodlValueUsd = x0 * targetPrice + y0;

  let lpValueUsd = 0;
  if (targetPrice <= lowerPrice) {
    const xAll = L * (1 / sqrtPa - 1 / sqrtPb);
    lpValueUsd = xAll * targetPrice;
  } else if (targetPrice >= upperPrice) {
    lpValueUsd = L * (sqrtPb - sqrtPa);
  } else {
    const sqrtP = Math.sqrt(targetPrice);
    const xNow = L * (1 / sqrtP - 1 / sqrtPb);
    const yNow = L * (sqrtP - sqrtPa);
    lpValueUsd = xNow * targetPrice + yNow;
  }

  const ilUsd = lpValueUsd - hodlValueUsd; // <= 0
  const ilPct = hodlValueUsd > 0 ? (ilUsd / hodlValueUsd) * 100 : 0;

  return {
    lpValueUsd,
    hodlValueUsd,
    ilUsd,
    ilPct,
    inRange: targetPrice >= lowerPrice && targetPrice <= upperPrice,
  };
}

export function runHistoricalPoolBacktest(
  targetPool: DexPoolSnapshot,
  siblingPools: DexPoolSnapshot[],
  candles: HistoricalCandle[],
  config: LpRangeConfig,
  timeframe: "hour" | "day"
): FullQuantReport {
  const currentSpot = candles.length > 0 ? candles[candles.length - 1].close : targetPool.priceUsd;
  const currentDepositPlan = computeClmmDeposit(
    currentSpot || 1,
    config.capitalUsd,
    config.rangeHalfWidthPct
  );

  // Build 41-point forward payoff & IL curve around current spot [-60%, +100%]
  const payoffCurve: PayoffCurvePoint[] = [];
  for (let pct = -60; pct <= 100; pct += 4) {
    const simPrice = currentDepositPlan.spotPrice * (1 + pct / 100);
    const ev = evaluateClmmPositionAtPrice({
      entryPrice: currentDepositPlan.spotPrice,
      lowerPrice: currentDepositPlan.lowerPrice,
      upperPrice: currentDepositPlan.upperPrice,
      capitalUsd: config.capitalUsd,
      targetPrice: simPrice,
    });
    payoffCurve.push({
      priceRatioPct: pct,
      simulatedPrice: simPrice,
      lpValueUsd: Math.round(ev.lpValueUsd * 100) / 100,
      hodlValueUsd: Math.round(ev.hodlValueUsd * 100) / 100,
      impermanentLossUsd: Math.round(ev.ilUsd * 100) / 100,
      impermanentLossPct: Math.round(ev.ilPct * 100) / 100,
      inRange: ev.inRange,
    });
  }

  // AMM price impact helper: dx / (Reserve/2 + dx)
  const activePoolReserve = Math.max(500, targetPool.reserveUsd + config.capitalUsd);
  const estimateSwapSlippageFraction = (notionalUsd: number) => {
    const halfRes = Math.max(250, activePoolReserve / 2);
    return Math.min(0.45, notionalUsd / (halfRes + notionalUsd));
  };

  // Backtest across real historical OHLCV bars
  const series = candles.length >= 2 ? candles : [
    {
      timestamp: Math.floor(Date.now() / 1000) - 3600,
      open: currentSpot,
      high: currentSpot,
      low: currentSpot,
      close: currentSpot,
      volumeUsd: targetPool.volume24hUsd / 24,
    },
    {
      timestamp: Math.floor(Date.now() / 1000),
      open: currentSpot,
      high: currentSpot,
      low: currentSpot,
      close: currentSpot,
      volumeUsd: targetPool.volume24hUsd / 24,
    },
  ];

  const entryPrice = series[0].close;
  const entryPlan = computeClmmDeposit(entryPrice, config.capitalUsd, config.rangeHalfWidthPct);
  const feeRate = config.feeTierPct / 100;
  const rebSwapFeeRate = config.rebalanceSwapFeePct / 100;

  // Strategy 1: Passive CLMM [Pa, Pb]
  let passiveCumFees = 0;
  let inRangeBars = 0;

  // Strategy 2: Auto-Recentering CLMM Vault
  let autoCapital = config.capitalUsd;
  let autoCenter = entryPrice;
  let autoPa = entryPlan.lowerPrice;
  let autoPb = entryPlan.upperPrice;
  let autoCumFees = 0;
  let autoCumDrag = 0;
  let autoRebalanceCount = 0;

  // Strategy 3: EMA(8)/EMA(21) Spot Trend Rule with Explicit DEX Fee & Slippage
  let emaFast = entryPrice;
  let emaSlow = entryPrice;
  const kFast = 2 / (8 + 1);
  const kSlow = 2 / (21 + 1);
  let spotInToken = true;
  let spotTokenUnits =
    (config.capitalUsd * (1 - rebSwapFeeRate - estimateSwapSlippageFraction(config.capitalUsd))) /
    entryPrice;
  let spotUsdcCash = 0;
  let spotCumDrag =
    config.capitalUsd * (rebSwapFeeRate + estimateSwapSlippageFraction(config.capitalUsd));
  let spotTrades = 1;

  // Peak trackers for Max Drawdown
  let peakPassive = config.capitalUsd;
  let maxDdPassive = 0;
  let peakAuto = config.capitalUsd;
  let maxDdAuto = 0;
  let peakSpot = config.capitalUsd;
  let maxDdSpot = 0;
  let peakHodl = config.capitalUsd;
  let maxDdHodl = 0;

  const logReturns: number[] = [];
  let totalSampledVolumeUsd = 0;

  const timeline: BacktestStepPoint[] = [];

  for (let i = 0; i < series.length; i++) {
    const c = series[i];
    totalSampledVolumeUsd += c.volumeUsd;
    if (i > 0 && series[i - 1].close > 0) {
      logReturns.push(Math.log(c.close / series[i - 1].close));
    }

    // Active range overlap fraction of candle [low, high] with [lower, upper]
    const overlapFraction = (low: number, high: number, pa: number, pb: number) => {
      const span = Math.max(1e-12, high - low);
      const oLow = Math.max(low, pa);
      const oHigh = Math.min(high, pb);
      if (oHigh < oLow) return 0;
      if (span <= 1e-11) return c.close >= pa && c.close <= pb ? 1 : 0;
      return Math.min(1, Math.max(0, (oHigh - oLow) / span));
    };

    // --- 1. Passive CLMM update ---
    const passOverlap = overlapFraction(c.low, c.high, entryPlan.lowerPrice, entryPlan.upperPrice);
    if (c.close >= entryPlan.lowerPrice && c.close <= entryPlan.upperPrice) {
      inRangeBars += 1;
    }
    if (i > 0 && passOverlap > 0) {
      // Effective pool share weighted by concentrated efficiency (capped so LP never exceeds 80% of pool fees)
      const effectiveShare = Math.min(
        0.8,
        (config.capitalUsd / activePoolReserve) * entryPlan.capitalEfficiencyMultiplier
      );
      passiveCumFees += c.volumeUsd * feeRate * effectiveShare * passOverlap;
    }
    const passEval = evaluateClmmPositionAtPrice({
      entryPrice,
      lowerPrice: entryPlan.lowerPrice,
      upperPrice: entryPlan.upperPrice,
      capitalUsd: config.capitalUsd,
      targetPrice: c.close,
    });
    const passiveNet = passEval.lpValueUsd + passiveCumFees;
    const hodlEq = passEval.hodlValueUsd;

    // --- 2. Auto-Recentering Vault update ---
    const autoOverlap = overlapFraction(c.low, c.high, autoPa, autoPb);
    if (i > 0 && autoOverlap > 0 && autoCapital > 0) {
      const autoEffShare = Math.min(
        0.8,
        (autoCapital / activePoolReserve) * entryPlan.capitalEfficiencyMultiplier
      );
      const barFee = c.volumeUsd * feeRate * autoEffShare * autoOverlap;
      autoCumFees += barFee;
    }
    const autoEval = evaluateClmmPositionAtPrice({
      entryPrice: autoCenter,
      lowerPrice: autoPa,
      upperPrice: autoPb,
      capitalUsd: autoCapital,
      targetPrice: c.close,
    });

    if (i > 0 && (c.close < autoPa || c.close > autoPb) && autoEval.lpValueUsd > 1) {
      // Price exited active range -> vault swaps ~50% of inventory back to 50/50 around new center
      const swapNotional = autoEval.lpValueUsd * 0.5;
      const slip = estimateSwapSlippageFraction(swapNotional);
      const rebalanceCost = swapNotional * (rebSwapFeeRate + slip);
      autoCumDrag += rebalanceCost;
      autoCapital = Math.max(0, autoEval.lpValueUsd - rebalanceCost);
      autoCenter = c.close;
      const w = Math.min(0.85, Math.max(0.02, config.rangeHalfWidthPct / 100));
      autoPa = autoCenter * (1 - w);
      autoPb = autoCenter * (1 + w);
      autoRebalanceCount += 1;
    }
    const autoCurrentMark =
      autoCenter === c.close ? autoCapital : autoEval.lpValueUsd;
    const autoNet = autoCurrentMark + autoCumFees;

    // --- 3. EMA(8)/EMA(21) Spot Trend Rule ---
    emaFast = c.close * kFast + emaFast * (1 - kFast);
    emaSlow = c.close * kSlow + emaSlow * (1 - kSlow);
    if (i >= 8) {
      if (!spotInToken && emaFast > emaSlow * 1.002 && spotUsdcCash > 1) {
        const slip = estimateSwapSlippageFraction(spotUsdcCash);
        const drag = spotUsdcCash * (rebSwapFeeRate + slip);
        spotCumDrag += drag;
        spotTokenUnits = (spotUsdcCash - drag) / c.close;
        spotUsdcCash = 0;
        spotInToken = true;
        spotTrades += 1;
      } else if (spotInToken && emaFast < emaSlow * 0.998 && spotTokenUnits > 0) {
        const grossUsd = spotTokenUnits * c.close;
        const slip = estimateSwapSlippageFraction(grossUsd);
        const drag = grossUsd * (rebSwapFeeRate + slip);
        spotCumDrag += drag;
        spotUsdcCash = Math.max(0, grossUsd - drag);
        spotTokenUnits = 0;
        spotInToken = false;
        spotTrades += 1;
      }
    }
    const spotNet = spotInToken ? spotTokenUnits * c.close : spotUsdcCash;

    // Update Drawdowns
    peakPassive = Math.max(peakPassive, passiveNet);
    maxDdPassive = Math.max(maxDdPassive, ((peakPassive - passiveNet) / peakPassive) * 100);

    peakAuto = Math.max(peakAuto, autoNet);
    maxDdAuto = Math.max(maxDdAuto, ((peakAuto - autoNet) / peakAuto) * 100);

    peakSpot = Math.max(peakSpot, spotNet);
    maxDdSpot = Math.max(maxDdSpot, ((peakSpot - spotNet) / peakSpot) * 100);

    peakHodl = Math.max(peakHodl, hodlEq);
    maxDdHodl = Math.max(maxDdHodl, ((peakHodl - hodlEq) / peakHodl) * 100);

    timeline.push({
      timestamp: c.timestamp,
      priceUsd: c.close,
      hodlEquityUsd: Math.round(hodlEq * 100) / 100,
      passiveClmmNetUsd: Math.round(passiveNet * 100) / 100,
      passiveGrossFeesUsd: Math.round(passiveCumFees * 100) / 100,
      passiveIlUsd: Math.round(passEval.ilUsd * 100) / 100,
      autoRecenterNetUsd: Math.round(autoNet * 100) / 100,
      autoRecenterDragUsd: Math.round(autoCumDrag * 100) / 100,
      momentumRuleNetUsd: Math.round(spotNet * 100) / 100,
      inInitialRange: c.close >= entryPlan.lowerPrice && c.close <= entryPlan.upperPrice,
    });
  }

  const last = timeline[timeline.length - 1];
  const elapsedHours = Math.max(
    1,
    (series[series.length - 1].timestamp - series[0].timestamp) / 3600
  );
  const annualFactor = (24 * 365) / elapsedHours;

  const mkStrategy = (
    id: StrategySummary["id"],
    name: string,
    subtitle: string,
    finalEq: number,
    grossFees: number,
    ilUsd: number,
    dragUsd: number,
    maxDd: number,
    tirPct: number | null,
    events: number
  ): StrategySummary => {
    const netRetUsd = finalEq - config.capitalUsd;
    const netRetPct = (netRetUsd / config.capitalUsd) * 100;
    return {
      id,
      name,
      subtitle,
      finalEquityUsd: Math.round(finalEq * 100) / 100,
      netReturnUsd: Math.round(netRetUsd * 100) / 100,
      netReturnPct: Math.round(netRetPct * 100) / 100,
      grossFeeIncomeUsd: Math.round(grossFees * 100) / 100,
      impermanentLossUsd: Math.round(ilUsd * 100) / 100,
      slippageAndFeeDragUsd: Math.round(dragUsd * 100) / 100,
      maxDrawdownPct: Math.round(maxDd * 100) / 100,
      timeInRangePct: tirPct !== null ? Math.round(tirPct * 10) / 10 : null,
      eventCount: events,
      annualizedNetAprPct: Math.max(-999, Math.min(9999, Math.round(netRetPct * annualFactor * 10) / 10)),
    };
  };

  const tirPct = (inRangeBars / series.length) * 100;
  const autoFinalMark = last.autoRecenterNetUsd - autoCumFees;
  const autoCrystallizedIl = autoFinalMark + autoCumDrag - last.hodlEquityUsd;

  const strategies: StrategySummary[] = [
    mkStrategy(
      "passive_clmm",
      `Passive CLMM (±${config.rangeHalfWidthPct}%)`,
      "Hold fixed ticks; zero rebalance swap bleed",
      last.passiveClmmNetUsd,
      passiveCumFees,
      last.passiveIlUsd,
      0,
      maxDdPassive,
      tirPct,
      0
    ),
    mkStrategy(
      "auto_recenter",
      "Auto-Recentering Vault",
      "Recenters out-of-range ticks; pays swap + AMM slippage",
      last.autoRecenterNetUsd,
      autoCumFees,
      Math.min(0, autoCrystallizedIl),
      autoCumDrag,
      maxDdAuto,
      100,
      autoRebalanceCount
    ),
    mkStrategy(
      "ema_momentum",
      "EMA(8/21) Spot Trend",
      "Directional rule net of DEX fees & pool-depth slippage",
      last.momentumRuleNetUsd,
      0,
      0,
      spotCumDrag,
      maxDdSpot,
      null,
      spotTrades
    ),
    mkStrategy(
      "hodl_benchmark",
      "Initial Basket HODL",
      "Unhedged passive token + USDC deposit benchmark",
      last.hodlEquityUsd,
      0,
      0,
      0,
      maxDdHodl,
      null,
      0
    ),
  ];

  // Realized annualized volatility from log returns
  let variance = 0;
  if (logReturns.length > 1) {
    const mean = logReturns.reduce((s, x) => s + x, 0) / logReturns.length;
    variance =
      logReturns.reduce((s, x) => s + (x - mean) ** 2, 0) / (logReturns.length - 1);
  }
  const periodsPerYear = timeframe === "day" ? 365 : 365 * 24;
  const realizedVolPct = Math.sqrt(variance * periodsPerYear) * 100;

  // Breakeven days to offset a +15% spot move's Impermanent Loss at observed daily fee rate
  const ilAt15Pct = Math.abs(
    evaluateClmmPositionAtPrice({
      entryPrice: currentDepositPlan.spotPrice,
      lowerPrice: currentDepositPlan.lowerPrice,
      upperPrice: currentDepositPlan.upperPrice,
      capitalUsd: config.capitalUsd,
      targetPrice: currentDepositPlan.spotPrice * 1.15,
    }).ilUsd
  );
  const dailyFeeRunRate = passiveCumFees / Math.max(0.1, elapsedHours / 24);
  const breakevenDays =
    dailyFeeRunRate > 0.05 ? Math.round((ilAt15Pct / dailyFeeRunRate) * 10) / 10 : null;

  const periodPriceChangePct =
    entryPrice > 0 ? ((series[series.length - 1].close - entryPrice) / entryPrice) * 100 : 0;

  let survivorshipWarning: string | null = null;
  if (targetPool.reserveUsd < 10_000) {
    survivorshipWarning = `THIN / DEPLETED POOL WARNING: Pool reserve is only $${targetPool.reserveUsd.toFixed(0)}. Backtest includes full AMM slippage drag without survivorship filtering.`;
  } else if (periodPriceChangePct < -45) {
    survivorshipWarning = `SEVERE DRAWDOWN REGIME (${periodPriceChangePct.toFixed(1)}%): Concentrated LP converts 100% into depreciating base asset below lower tick.`;
  }

  // Multi-venue comparison across sibling pools on Solana
  const venueComparison: VenueComparisonRow[] = siblingPools.map((p) => {
    const res = Math.max(1, p.reserveUsd);
    const volToRes = p.volume24hUsd / res;
    const fullApr = volToRes * (p.feeTierPct / 100) * 365 * 100;
    const concApr = Math.min(9999, fullApr * currentDepositPlan.capitalEfficiencyMultiplier);
    const swap5kSlip = (5000 / (res / 2 + 5000)) * 100;

    let verdictTag: VenueComparisonRow["verdictTag"] = "FRAGMENTED";
    if (p.reserveUsd >= 100_000 && volToRes >= 0.4) verdictTag = "OPTIMAL_YIELD_DEPTH";
    else if (p.reserveUsd < 50_000 && volToRes >= 1.0) verdictTag = "HIGH_TURNOVER_THIN";
    else if (p.reserveUsd >= 250_000) verdictTag = "DEEP_LOW_YIELD";

    return {
      poolAddress: p.poolAddress,
      name: p.name,
      dexId: p.dexId,
      feeTierPct: p.feeTierPct,
      reserveUsd: p.reserveUsd,
      volume24hUsd: p.volume24hUsd,
      volToReserveRatio: Math.round(volToRes * 100) / 100,
      estimatedFullRangeFeeAprPct: Math.round(fullApr * 10) / 10,
      estimatedConcentratedFeeAprPct: Math.round(concApr * 10) / 10,
      swap5kSlippagePct: Math.round(swap5kSlip * 100) / 100,
      verdictTag,
    };
  });

  return {
    depositPlan: currentDepositPlan,
    payoffCurve,
    timeline,
    strategies,
    venueComparison,
    riskMetrics: {
      realizedVolatilityAnnualPct: Math.round(realizedVolPct * 10) / 10,
      periodPriceChangePct: Math.round(periodPriceChangePct * 100) / 100,
      periodHours: Math.round(elapsedHours),
      totalSampledVolumeUsd: Math.round(totalSampledVolumeUsd),
      breakevenDaysFor15PctMove: breakevenDays,
      survivorshipWarning,
    },
    assumptions: {
      feeTierPct: config.feeTierPct,
      rebalanceSwapFeePct: config.rebalanceSwapFeePct,
      ammSlippageModel: "Constant-Product Depth Impact: dx / (Reserve_USD/2 + dx)",
      candleResolution: timeframe === "day" ? "1D Historical OHLCV" : "1H Historical OHLCV",
      candleCount: series.length,
    },
  };
}
