"use client";

import React, { useState } from "react";
import type { BacktestStepPoint } from "@/lib/quantEngine";

export function EquityBacktestChart({
  timeline,
  capitalUsd,
  rangeHalfWidthPct,
}: {
  timeline: BacktestStepPoint[];
  capitalUsd: number;
  rangeHalfWidthPct: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!timeline || timeline.length < 2) {
    return (
      <div className="h-60 rounded-2xl border border-zinc-800 bg-zinc-950/80 flex items-center justify-center text-xs font-mono text-zinc-500">
        Insufficient historical OHLCV bars for equity simulation.
      </div>
    );
  }

  const width = 760;
  const height = 240;
  const padTop = 18;
  const padBottom = 30;
  const padLeft = 12;
  const padRight = 72;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  let minVal = capitalUsd * 0.96;
  let maxVal = capitalUsd * 1.04;

  for (const pt of timeline) {
    for (const v of [
      pt.passiveClmmNetUsd,
      pt.autoRecenterNetUsd,
      pt.momentumRuleNetUsd,
      pt.hodlEquityUsd,
    ]) {
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
    }
  }

  const span = Math.max(1, maxVal - minVal);
  const xAt = (i: number) => padLeft + (i / (timeline.length - 1)) * plotW;
  const yAt = (v: number) => padTop + plotH - ((v - minVal) / span) * plotH;

  const buildPath = (getter: (p: BacktestStepPoint) => number) =>
    timeline
      .map((p, i) => `${i === 0 ? "M" : "L"} ${xAt(i).toFixed(1)} ${yAt(getter(p)).toFixed(1)}`)
      .join(" ");

  const active =
    hoverIdx !== null && timeline[hoverIdx]
      ? timeline[hoverIdx]
      : timeline[timeline.length - 1];

  return (
    <div className="rounded-2xl border border-zinc-800/90 bg-[#0d0d11] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-100">
            Historical Strategy Equity Curve (Net of IL, Fees &amp; AMM Slippage)
          </h3>
          <p className="text-[11px] text-zinc-400">
            Green bottom strip marks bars where spot stayed inside initial ±{rangeHalfWidthPct}% CLMM ticks
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums">
          <span className="flex items-center gap-1.5 text-amber-400">
            <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
            Passive CLMM: <strong>${active.passiveClmmNetUsd.toLocaleString()}</strong>
          </span>
          <span className="flex items-center gap-1.5 text-indigo-400">
            <span className="w-2.5 h-0.5 bg-indigo-400 inline-block" />
            Auto-Vault: <strong>${active.autoRecenterNetUsd.toLocaleString()}</strong>
          </span>
          <span className="flex items-center gap-1.5 text-emerald-400">
            <span className="w-2.5 h-0.5 bg-emerald-400 inline-block" />
            EMA Rule: <strong>${active.momentumRuleNetUsd.toLocaleString()}</strong>
          </span>
          <span className="flex items-center gap-1.5 text-zinc-400">
            <span className="w-2.5 h-0.5 bg-zinc-500 inline-block" />
            HODL: <strong>${active.hodlEquityUsd.toLocaleString()}</strong>
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-56 select-none overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Gridlines & Principal baseline */}
        {[0, 0.25, 0.5, 0.75, 1].map((r, idx) => {
          const y = padTop + plotH * r;
          const val = maxVal - span * r;
          return (
            <g key={idx}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#1f1f26"
                strokeDasharray="3 3"
              />
              <text
                x={width - padRight + 6}
                y={y + 3}
                fill="#71717a"
                fontSize="10"
                fontFamily="monospace"
              >
                ${val >= 1000 ? `${(val / 1000).toFixed(2)}k` : val.toFixed(0)}
              </text>
            </g>
          );
        })}

        {/* Initial capital reference line */}
        <line
          x1={padLeft}
          y1={yAt(capitalUsd)}
          x2={width - padRight}
          y2={yAt(capitalUsd)}
          stroke="#52525b"
          strokeWidth={1}
          strokeDasharray="4 4"
        />

        {/* In-range status strip along bottom */}
        {timeline.map((pt, i) => {
          const x = xAt(i);
          const w = Math.max(2, plotW / timeline.length + 0.5);
          return (
            <rect
              key={`ir-${i}`}
              x={x}
              y={height - 20}
              width={w}
              height={4}
              fill={pt.inInitialRange ? "rgba(16, 185, 129, 0.65)" : "rgba(244, 63, 94, 0.55)"}
            />
          );
        })}

        {/* 4 Strategy Curves */}
        <path
          d={buildPath((p) => p.hodlEquityUsd)}
          fill="none"
          stroke="#71717a"
          strokeWidth={1.4}
          strokeDasharray="3 3"
        />
        <path
          d={buildPath((p) => p.momentumRuleNetUsd)}
          fill="none"
          stroke="#10b981"
          strokeWidth={1.7}
        />
        <path
          d={buildPath((p) => p.autoRecenterNetUsd)}
          fill="none"
          stroke="#818cf8"
          strokeWidth={1.9}
        />
        <path
          d={buildPath((p) => p.passiveClmmNetUsd)}
          fill="none"
          stroke="#f59e0b"
          strokeWidth={2.4}
        />

        {/* Hover Crosshair */}
        {hoverIdx !== null && timeline[hoverIdx] && (
          <line
            x1={xAt(hoverIdx)}
            y1={padTop}
            x2={xAt(hoverIdx)}
            y2={height - 16}
            stroke="#f59e0b"
            strokeOpacity={0.5}
            strokeDasharray="2 2"
          />
        )}

        {/* Invisible hover columns */}
        {timeline.map((_, i) => {
          const colW = plotW / timeline.length;
          return (
            <rect
              key={`h-${i}`}
              x={padLeft + i * colW}
              y={0}
              width={Math.max(2, colW)}
              height={height}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
            />
          );
        })}

        {/* Date labels */}
        {[0, Math.floor(timeline.length / 2), timeline.length - 1].map((idx) => {
          const pt = timeline[idx];
          if (!pt) return null;
          const dt = new Date(pt.timestamp * 1000);
          const lbl = `${dt.getUTCMonth() + 1}/${dt.getUTCDate()} ${String(
            dt.getUTCHours()
          ).padStart(2, "0")}:00`;
          return (
            <text
              key={`dt-${idx}`}
              x={xAt(idx)}
              y={height - 4}
              textAnchor={idx === 0 ? "start" : idx === timeline.length - 1 ? "end" : "middle"}
              fill="#71717a"
              fontSize="9.5"
              fontFamily="monospace"
            >
              {lbl}
            </text>
          );
        })}
      </svg>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-800/80 text-[11px] font-mono text-zinc-400 tabular-nums">
        <span>
          Bar Timestamp:{" "}
          <strong className="text-zinc-200">
            {new Date(active.timestamp * 1000).toUTCString()}
          </strong>
        </span>
        <span>
          Cum. Gross LP Fees:{" "}
          <strong className="text-emerald-400">+${active.passiveGrossFeesUsd.toFixed(2)}</strong> ·
          Impermanent Loss:{" "}
          <strong className="text-rose-400">${active.passiveIlUsd.toFixed(2)}</strong> · Vault
          Rebalance Bleed:{" "}
          <strong className="text-amber-300">-${active.autoRecenterDragUsd.toFixed(2)}</strong>
        </span>
      </div>
    </div>
  );
}
