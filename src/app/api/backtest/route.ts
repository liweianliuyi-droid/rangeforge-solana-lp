import { NextRequest, NextResponse } from "next/server";
import {
  fetchJupiterLpZapQuote,
  fetchPoolHistoricalCandles,
  inspectSolanaPoolL1,
  resolvePoolAndSiblings,
} from "@/lib/marketData";
import { runHistoricalPoolBacktest } from "@/lib/quantEngine";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const query = String(
      body?.query || "4hZm9mBGP4A8hXM9TB7DnfqfYT7qrXr58q8jYXcXLDo3"
    ).trim();
    const capitalUsd = Math.max(50, Math.min(5_000_000, Number(body?.capitalUsd || 5000)));
    const rangeHalfWidthPct = Math.max(
      2,
      Math.min(80, Number(body?.rangeHalfWidthPct || 15))
    );
    const timeframe: "hour" | "day" = body?.timeframe === "day" ? "day" : "hour";
    const apiKey = body?.coingeckoApiKey || undefined;

    const { targetPool, siblingPools, sourceTier } = await resolvePoolAndSiblings(
      query,
      apiKey
    );

    const feeTierPct =
      body?.customFeeTierPct !== undefined && Number(body.customFeeTierPct) > 0
        ? Number(body.customFeeTierPct)
        : targetPool.feeTierPct;

    const [candles, solanaL1] = await Promise.all([
      fetchPoolHistoricalCandles(
        targetPool.poolAddress,
        timeframe,
        timeframe === "day" ? 90 : 168,
        apiKey
      ),
      inspectSolanaPoolL1(targetPool.poolAddress),
    ]);

    const quantReport = runHistoricalPoolBacktest(
      targetPool,
      siblingPools,
      candles,
      {
        capitalUsd,
        rangeHalfWidthPct,
        feeTierPct,
        rebalanceSwapFeePct: 0.30,
      },
      timeframe
    );

    const baseUsdcNeeded =
      (capitalUsd * quantReport.depositPlan.baseWeightPct) / 100;
    const jupiterZap = await fetchJupiterLpZapQuote({
      baseTokenMint: targetPool.baseTokenAddress,
      usdcSwapAmount: baseUsdcNeeded,
    });

    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      sourceTier,
      targetPool,
      solanaL1,
      jupiterZap,
      quantReport,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to execute historical LP backtest." },
      { status: 500 }
    );
  }
}
