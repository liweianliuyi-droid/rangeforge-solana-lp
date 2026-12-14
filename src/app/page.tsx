"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  BarChart3,
  Clock,
  Coins,
  Flame,
  Gauge,
  KeyRound,
  Layers,
  Loader2,
  Scale,
  Search,
  Sliders,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import type {
  DexPoolSnapshot,
  JupiterZapQuote,
  SolanaPoolL1Info,
} from "@/lib/marketData";
import type { FullQuantReport } from "@/lib/quantEngine";
import { EquityBacktestChart } from "@/components/EquityBacktestChart";
import { PayoffSmileChart } from "@/components/PayoffSmileChart";

interface BacktestApiResponse {
  generatedAt: string;
  sourceTier: string;
  targetPool: DexPoolSnapshot;
  solanaL1: SolanaPoolL1Info | null;
  jupiterZap: JupiterZapQuote | null;
  quantReport: FullQuantReport;
}

const MARKET_PRESETS = [
  {
    label: "TSLA / USDC",
    category: "Tokenized Stock · Orca",
    query: "4hZm9mBGP4A8hXM9TB7DnfqfYT7qrXr58q8jYXcXLDo3",
  },
  {
    label: "NVDA / SOL",
    category: "Tokenized Stock · Raydium CLMM",
    query: "39WocYEPr94xTaR7xpc9phndeH7cm1mBzQTkg7aHh1cZ",
  },
  {
    label: "PAXG / GLDx",
    category: "Tokenized Gold · Orca",
    query: "FVPtVD8MxN3bU9f8rFyMeyACrYNx31gagRRHKDLwQ2i9",
  },
  {
    label: "JUP / SOL",
    category: "DeFi Core · Solana DEX",
    query: "C8Gr6AUuq9hEdSYJzoEpNcdjpojPZwqG5MtQbeouNNwg",
  },
  {
    label: "POPCAT / SOL",
    category: "High-Vol Meme Stress",
    query: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr",
  },
];

function fmtUsd(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "$0.00";
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${sign}$${(abs / 1_000).toFixed(2)}K`;
  if (abs >= 1) return `${sign}$${abs.toFixed(2)}`;
  if (abs > 0) return `${sign}$${abs.toPrecision(4)}`;
  return "$0.00";
}

function fmtPrice(p: number): string {
  if (!Number.isFinite(p) || p === 0) return "$0.00";
  if (p >= 100) return `$${p.toFixed(2)}`;
  if (p >= 1) return `$${p.toFixed(4)}`;
  return `$${p.toPrecision(4)}`;
}

export default function RangeForgeDesk() {
  const [query, setQuery] = useState(MARKET_PRESETS[0].query);
  const [capitalUsd, setCapitalUsd] = useState(5000);
  const [rangeHalfWidthPct, setRangeHalfWidthPct] = useState(15);
  const [timeframe, setTimeframe] = useState<"hour" | "day">("hour");

  const [cgKey, setCgKey] = useState("");
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [connectedWallet, setConnectedWallet] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<BacktestApiResponse | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("rangeforge_cg_key") || "";
      setCgKey(saved);
    } catch {
      // ignore
    }
  }, []);

  const runSimulation = useCallback(
    async (opts?: {
      overrideQuery?: string;
      overrideCap?: number;
      overrideWidth?: number;
      overrideTf?: "hour" | "day";
    }) => {
      setLoading(true);
      setError(null);
      try {
        const resp = await fetch("/api/backtest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            query: opts?.overrideQuery ?? query,
            capitalUsd: opts?.overrideCap ?? capitalUsd,
            rangeHalfWidthPct: opts?.overrideWidth ?? rangeHalfWidthPct,
            timeframe: opts?.overrideTf ?? timeframe,
            coingeckoApiKey: cgKey.trim() || undefined,
          }),
        });
        const json = await resp.json();
        if (!resp.ok) throw new Error(json.error || "Backtest simulation failed");
        setData(json);
      } catch (err: any) {
        setError(err?.message || "Failed to load historical Solana pool data");
      } finally {
        setLoading(false);
      }
    },
    [query, capitalUsd, rangeHalfWidthPct, timeframe, cgKey]
  );

  useEffect(() => {
    runSimulation({ overrideQuery: MARKET_PRESETS[0].query });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connectWallet = async () => {
    const provider =
      (window as any)?.phantom?.solana ||
      (window as any)?.solflare ||
      (window as any)?.solana;
    if (!provider) {
      alert(
        "No injected Solana wallet (Phantom / Solflare) found in this browser. All LP planning, historical backtesting, and live Jupiter Zap quotes remain 100% functional!"
      );
      return;
    }
    try {
      const r = await provider.connect();
      const pk = r?.publicKey?.toString() || provider?.publicKey?.toString();
      if (pk) setConnectedWallet(pk);
    } catch {
      // ignore cancel
    }
  };

  const report = data?.quantReport;
  const pool = data?.targetPool;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Quantitative Desk Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/90 bg-[#09090b]/90 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center shadow-lg shadow-amber-500/20">
              <Scale className="w-5 h-5 text-zinc-950 stroke-[2.3]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold tracking-tight text-base text-white">
                  RangeForge
                </span>
                <span className="text-[10.5px] font-mono px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  NO-BIAS LP &amp; DEX BACKTESTER
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 hidden sm:block">
                Solana CLMM Position Planner &amp; Historical Backtester Across Crypto, Tokenized Stocks &amp; Gold
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noreferrer"
              className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/15 text-[11px] font-mono text-amber-300 transition"
            >
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              Data powered by CoinGecko API
            </a>

            <button
              type="button"
              onClick={() => setKeyModalOpen(true)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 transition flex items-center gap-1.5 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">
                {cgKey.trim() ? "Analyst Key Active" : "API Key"}
              </span>
            </button>

            <button
              type="button"
              onClick={connectWallet}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-zinc-950 transition flex items-center gap-1.5 cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5" />
              {connectedWallet
                ? `${connectedWallet.slice(0, 4)}..${connectedWallet.slice(-4)}`
                : "Connect Solana"}
            </button>
          </div>
        </div>
      </header>

      {/* Optional CoinGecko Analyst API Key Modal */}
      {keyModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">CoinGecko API Key (Optional)</h2>
              <button
                type="button"
                onClick={() => setKeyModalOpen(false)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              RangeForge runs live out-of-the-box via CoinGecko Onchain v2 feeds. Add an Analyst Pro key
              to unlock deeper historical candle lookbacks and Pro rate limits.
            </p>
            <input
              type="password"
              value={cgKey}
              onChange={(e) => setCgKey(e.target.value)}
              placeholder="CG-xxxxxxxxxxxxxxxxxxxx"
              className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-mono text-zinc-100 focus:outline-none focus:border-amber-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.setItem("rangeforge_cg_key", cgKey.trim());
                  } catch {}
                  setKeyModalOpen(false);
                }}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-zinc-950 cursor-pointer"
              >
                Save Key
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Top Pool Selector & Cross-Asset Presets (Crypto + Tokenized Equities + Gold) */}
        <section className="rounded-2xl border border-zinc-800/90 bg-[#0d0d11] p-4 space-y-3.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (query.trim()) runSimulation({ overrideQuery: query.trim() });
            }}
            className="flex flex-col lg:flex-row gap-2.5"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Paste ANY Solana pool address (including dead/illiquid pools), token mint, or ticker (TSLA, NVDA, PAXG, JUP)..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-mono text-zinc-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Capital Preset Pills */}
              <div className="flex items-center rounded-xl bg-zinc-950 border border-zinc-800 p-1 text-xs font-mono">
                <span className="px-2 text-zinc-500 text-[11px]">Capital:</span>
                {[1000, 5000, 25000, 100000].map((cap) => (
                  <button
                    key={cap}
                    type="button"
                    onClick={() => {
                      setCapitalUsd(cap);
                      runSimulation({ overrideCap: cap });
                    }}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                      capitalUsd === cap
                        ? "bg-amber-500 text-zinc-950 font-semibold"
                        : "text-zinc-300 hover:text-white"
                    }`}
                  >
                    ${cap >= 1000 ? `${cap / 1000}K` : cap}
                  </button>
                ))}
              </div>

              {/* Range Width Pills */}
              <div className="flex items-center rounded-xl bg-zinc-950 border border-zinc-800 p-1 text-xs font-mono">
                <span className="px-2 text-zinc-500 text-[11px]">Ticks:</span>
                {[5, 15, 30, 50].map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => {
                      setRangeHalfWidthPct(w);
                      runSimulation({ overrideWidth: w });
                    }}
                    className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                      rangeHalfWidthPct === w
                        ? "bg-indigo-500 text-white font-semibold"
                        : "text-zinc-300 hover:text-white"
                    }`}
                  >
                    ±{w}%
                  </button>
                ))}
              </div>

              {/* Timeframe Toggle */}
              <div className="flex items-center rounded-xl bg-zinc-950 border border-zinc-800 p-1 text-xs font-mono">
                {(["hour", "day"] as const).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => {
                      setTimeframe(tf);
                      runSimulation({ overrideTf: tf });
                    }}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                      timeframe === tf
                        ? "bg-zinc-800 text-amber-300 font-semibold"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    {tf === "hour" ? "1H · 7D" : "1D · 90D"}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-zinc-950 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Backtesting...
                  </>
                ) : (
                  <>
                    <Sliders className="w-4 h-4" />
                    Run Backtest
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Cross-Asset Solana Benchmarks */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono text-zinc-500">
              Cross-Asset Solana Pools (Crypto + Tokenized Stocks &amp; Commodities):
            </span>
            {MARKET_PRESETS.map((p) => (
              <button
                key={p.query}
                type="button"
                onClick={() => {
                  setQuery(p.query);
                  runSimulation({ overrideQuery: p.query });
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border transition cursor-pointer flex items-center gap-1.5 ${
                  query === p.query
                    ? "bg-amber-500/15 border-amber-500/45 text-amber-200"
                    : "bg-zinc-900/90 border-zinc-800 text-zinc-300 hover:border-zinc-700"
                }`}
              >
                <strong className="text-amber-400">{p.label}</strong>
                <span className="text-zinc-500">{p.category}</span>
              </button>
            ))}
          </div>
        </section>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs font-mono text-rose-200 flex items-center gap-2 break-all">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading && !data && (
          <div className="rounded-2xl border border-zinc-800 bg-[#0d0d11] p-14 flex flex-col items-center justify-center gap-3 text-zinc-400">
            <Loader2 className="w-7 h-7 text-amber-400 animate-spin" />
            <span className="text-xs font-mono">
              Replaying historical CoinGecko Onchain OHLCV candles &amp; AMM pool slippage...
            </span>
          </div>
        )}

        {data && pool && report && (
          <>
            {/* Survivorship / Thin-Pool Risk Banner if triggered */}
            {report.riskMetrics.survivorshipWarning && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs font-mono text-amber-200 flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{report.riskMetrics.survivorshipWarning}</span>
              </div>
            )}

            {/* Active Pool Telemetry Header */}
            <section className="rounded-2xl border border-zinc-800/90 bg-[#0d0d11] p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-lg font-bold text-white">{pool.name}</h1>
                    <span className="px-2 py-0.5 rounded text-xs font-mono bg-amber-500/15 text-amber-300 border border-amber-500/30">
                      {pool.dexId.toUpperCase()} · {report.assumptions.feeTierPct}% Fee Tier
                    </span>
                    {data.solanaL1 && (
                      <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                        {data.solanaL1.ammProtocolLabel} · Slot #{data.solanaL1.slot.toLocaleString()}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-zinc-400 mt-1">
                    Pool Address: {pool.poolAddress} · Backtest Window: {report.assumptions.candleCount} bars (
                    {report.riskMetrics.periodHours}h) · Sampled Volume:{" "}
                    <strong className="text-zinc-200">
                      {fmtUsd(report.riskMetrics.totalSampledVolumeUsd)}
                    </strong>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-right font-mono tabular-nums">
                  <div>
                    <div className="text-[10.5px] text-zinc-400">Spot Price</div>
                    <div className="text-base font-bold text-white">{fmtPrice(pool.priceUsd)}</div>
                  </div>
                  <div>
                    <div className="text-[10.5px] text-zinc-400">Pool Reserve</div>
                    <div className="text-base font-bold text-amber-300">
                      {fmtUsd(pool.reserveUsd)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10.5px] text-zinc-400">Realized Vol (Ann.)</div>
                    <div className="text-base font-bold text-indigo-300">
                      {report.riskMetrics.realizedVolatilityAnnualPct.toFixed(1)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[10.5px] text-zinc-400">CLMM Efficiency</div>
                    <div className="text-base font-bold text-emerald-400">
                      {report.depositPlan.capitalEfficiencyMultiplier}x vs Full-Range
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* 4-Strategy Side-by-Side PnL & Explicit Risk Attribution Cards */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {report.strategies.map((st) => {
                const isPositive = st.netReturnUsd >= 0;
                const borderAccent =
                  st.id === "passive_clmm"
                    ? "border-amber-500/45"
                    : st.id === "auto_recenter"
                      ? "border-indigo-500/40"
                      : st.id === "ema_momentum"
                        ? "border-emerald-500/35"
                        : "border-zinc-800";

                return (
                  <div
                    key={st.id}
                    className={`rounded-2xl border ${borderAccent} bg-[#0d0d11] p-4 flex flex-col justify-between space-y-3`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">{st.name}</span>
                        <span
                          className={`text-xs font-mono font-bold px-1.5 py-0.5 rounded tabular-nums ${
                            isPositive
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-rose-500/15 text-rose-400"
                          }`}
                        >
                          {isPositive ? "+" : ""}
                          {st.netReturnPct.toFixed(2)}%
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-0.5">{st.subtitle}</p>
                    </div>

                    <div className="pt-1 border-t border-zinc-800/80 space-y-1.5 text-xs font-mono tabular-nums">
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Final Equity:</span>
                        <strong className="text-white">${st.finalEquityUsd.toLocaleString()}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Gross LP Fees:</span>
                        <span className="text-emerald-400">
                          +${st.grossFeeIncomeUsd.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Impermanent Loss:</span>
                        <span className="text-rose-400">
                          ${st.impermanentLossUsd.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Swap &amp; Slippage Drag:</span>
                        <span className="text-amber-300">
                          -${st.slippageAndFeeDragUsd.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Max Drawdown:</span>
                        <span className="text-rose-300">-{st.maxDrawdownPct.toFixed(2)}%</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">
                          {st.timeInRangePct !== null ? "Time In Range:" : "Executed Swaps:"}
                        </span>
                        <span className="text-zinc-200">
                          {st.timeInRangePct !== null
                            ? `${st.timeInRangePct}%`
                            : `${st.eventCount} trades`}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>

            {/* Main Quantitative Charts Row: 7-col Equity Curve + 5-col IL Smile & LP Deposit Planner */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-7 space-y-4">
                <EquityBacktestChart
                  timeline={report.timeline}
                  capitalUsd={capitalUsd}
                  rangeHalfWidthPct={rangeHalfWidthPct}
                />

                {/* Transparent Assumptions & Execution Reality Box */}
                <div className="rounded-2xl border border-zinc-800/90 bg-[#0d0d11] p-4 space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <Gauge className="w-4 h-4" />
                    Explicit Fee, Slippage &amp; Survivorship-Bias Assumptions
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px] font-mono text-zinc-300">
                    <div className="rounded-xl bg-zinc-950 border border-zinc-800/80 p-2.5">
                      <div className="text-zinc-500">LP Fee &amp; Rebalance Cost</div>
                      <div className="mt-0.5">
                        Pool Fee: <strong>{report.assumptions.feeTierPct}%</strong> · Swap Fee:{" "}
                        <strong>{report.assumptions.rebalanceSwapFeePct}%</strong>
                      </div>
                    </div>
                    <div className="rounded-xl bg-zinc-950 border border-zinc-800/80 p-2.5">
                      <div className="text-zinc-500">AMM Depth Impact Model</div>
                      <div className="mt-0.5 truncate" title={report.assumptions.ammSlippageModel}>
                        {report.assumptions.ammSlippageModel}
                      </div>
                    </div>
                    <div className="rounded-xl bg-zinc-950 border border-zinc-800/80 p-2.5">
                      <div className="text-zinc-500">+15% Move IL Breakeven</div>
                      <div className="mt-0.5 text-amber-300">
                        {report.riskMetrics.breakevenDaysFor15PctMove !== null
                          ? `${report.riskMetrics.breakevenDaysFor15PctMove} active days`
                          : "Insufficient fee velocity"}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right 5 Columns: Payoff Smile + Exact CLMM Deposit Split & Live Jupiter Zap Quote */}
              <div className="lg:col-span-5 space-y-4">
                <PayoffSmileChart
                  curve={report.payoffCurve}
                  rangeHalfWidthPct={rangeHalfWidthPct}
                />

                {/* CLMM Position Sizer & Live Solana Jupiter Single-Sided Zap */}
                <div className="rounded-2xl border border-amber-500/30 bg-gradient-to-br from-[#13110c] to-[#0d0d11] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4 text-amber-400" />
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
                        CLMM Tick Deposit &amp; Jupiter Zap Sizer
                      </h3>
                    </div>
                    <span className="text-[11px] font-mono text-amber-300">
                      ${capitalUsd.toLocaleString()} Principal
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs font-mono tabular-nums">
                    <div className="rounded-xl bg-zinc-950/90 border border-zinc-800 p-2.5">
                      <div className="text-[10.5px] text-zinc-400">Lower Tick (Pa)</div>
                      <div className="text-sm font-bold text-rose-300 mt-0.5">
                        {fmtPrice(report.depositPlan.lowerPrice)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-zinc-950/90 border border-zinc-800 p-2.5">
                      <div className="text-[10.5px] text-zinc-400">Upper Tick (Pb)</div>
                      <div className="text-sm font-bold text-emerald-300 mt-0.5">
                        {fmtPrice(report.depositPlan.upperPrice)}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl bg-zinc-950/90 border border-zinc-800 p-3 space-y-2 text-xs font-mono tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-zinc-400">
                        {pool.baseSymbol} Leg ({report.depositPlan.baseWeightPct}%):
                      </span>
                      <strong className="text-white">
                        {report.depositPlan.baseTokenUnits.toLocaleString(undefined, {
                          maximumFractionDigits: 4,
                        })}{" "}
                        {pool.baseSymbol}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">
                        {pool.quoteSymbol} Leg ({report.depositPlan.quoteWeightPct}%):
                      </span>
                      <strong className="text-white">
                        ${report.depositPlan.quoteUsdAmount.toFixed(2)} equiv.
                      </strong>
                    </div>
                  </div>

                  {data.jupiterZap && (
                    <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3 space-y-1 text-[11px] font-mono">
                      <div className="flex items-center justify-between text-indigo-200 font-semibold">
                        <span className="flex items-center gap-1.5">
                          <ArrowRightLeft className="w-3.5 h-3.5 text-indigo-400" />
                          Jupiter Single-Sided USDC Zap Quote
                        </span>
                        <span>Impact: {data.jupiterZap.priceImpactPct}%</span>
                      </div>
                      <div className="text-zinc-300">
                        Swap <strong>${data.jupiterZap.swapUsdAmount.toLocaleString()} USDC</strong> →{" "}
                        <strong>{pool.baseSymbol}</strong> via [
                        {data.jupiterZap.routeDexes.join(" → ")}]
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Multi-Venue Solana DEX Pool Comparator (Raydium vs Orca vs Meteora) */}
            <section className="rounded-2xl border border-zinc-800/90 bg-[#0d0d11] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-zinc-800/90 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-amber-400" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
                    Cross-DEX Pool Yield &amp; Depth Comparison for {pool.baseSymbol} (Click Any Venue to Backtest)
                  </h3>
                </div>
                <span className="text-[11px] font-mono text-zinc-400">
                  Compares Raydium, Orca &amp; Meteora liquidity pools via CoinGecko Onchain
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="border-b border-zinc-800 text-[10.5px] text-zinc-400 bg-zinc-950/70">
                      <th className="py-2.5 px-5">Pool &amp; Venue</th>
                      <th className="py-2.5 px-3 text-right">Fee Tier</th>
                      <th className="py-2.5 px-3 text-right">Reserve USD</th>
                      <th className="py-2.5 px-3 text-right">24h Volume</th>
                      <th className="py-2.5 px-3 text-right">Vol / Liq</th>
                      <th className="py-2.5 px-3 text-right">Full-Range APR</th>
                      <th className="py-2.5 px-3 text-right">±{rangeHalfWidthPct}% CLMM APR</th>
                      <th className="py-2.5 px-5 text-right">$5K Swap Slip</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60">
                    {report.venueComparison.map((v) => {
                      const isCurrent = v.poolAddress === pool.poolAddress;
                      return (
                        <tr
                          key={v.poolAddress}
                          onClick={() => {
                            setQuery(v.poolAddress);
                            runSimulation({ overrideQuery: v.poolAddress });
                          }}
                          className={`cursor-pointer transition ${
                            isCurrent
                              ? "bg-amber-500/10"
                              : "hover:bg-zinc-900/60"
                          }`}
                        >
                          <td className="py-2.5 px-5">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-white">{v.name}</span>
                              {isCurrent && (
                                <span className="px-1.5 py-0.5 rounded text-[9.5px] bg-amber-500 text-zinc-950 font-bold">
                                  ACTIVE
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-zinc-500">
                              {v.dexId} · {v.poolAddress.slice(0, 6)}...{v.poolAddress.slice(-4)}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right text-zinc-300">
                            {v.feeTierPct}%
                          </td>
                          <td className="py-2.5 px-3 text-right text-amber-300">
                            {fmtUsd(v.reserveUsd)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-zinc-200">
                            {fmtUsd(v.volume24hUsd)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-indigo-300">
                            {v.volToReserveRatio.toFixed(2)}x
                          </td>
                          <td className="py-2.5 px-3 text-right text-emerald-400">
                            {v.estimatedFullRangeFeeAprPct.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-3 text-right text-amber-400 font-semibold">
                            {v.estimatedConcentratedFeeAprPct.toFixed(1)}%
                          </td>
                          <td
                            className={`py-2.5 px-5 text-right ${
                              v.swap5kSlippagePct > 3
                                ? "text-rose-400"
                                : "text-zinc-300"
                            }`}
                          >
                            {v.swap5kSlippagePct.toFixed(2)}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>

      <footer className="border-t border-zinc-800/80 py-4 px-6 flex flex-wrap items-center justify-between gap-2 max-w-[1440px] w-full mx-auto text-[11px] font-mono text-zinc-500">
        <span>
          RangeForge · Solana Quantitative LP Planner &amp; No-Bias DEX Backtester (Trading &amp; Financial Markets Track)
        </span>
        <a
          href="https://www.coingecko.com/en/api"
          target="_blank"
          rel="noreferrer"
          className="text-amber-300 hover:text-amber-200 underline underline-offset-2"
        >
          Market &amp; Historical Pool Data powered by CoinGecko API
        </a>
      </footer>
    </div>
  );
}
