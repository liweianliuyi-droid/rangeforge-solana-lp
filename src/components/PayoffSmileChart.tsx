"use client";

import React, { useState } from "react";
import type { PayoffCurvePoint } from "@/lib/quantEngine";

export function PayoffSmileChart({
  curve,
  rangeHalfWidthPct,
}: {
  curve: PayoffCurvePoint[];
  rangeHalfWidthPct: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!curve || curve.length < 3) return null;

  const width = 460;
  const height = 210;
  const padTop = 16;
  const padBottom = 28;
  const padLeft = 12;
  const padRight = 56;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  let minIl = -25;
  for (const p of curve) {
    if (p.impermanentLossPct < minIl) minIl = p.impermanentLossPct;
  }
  minIl = Math.min(-10, Math.floor(minIl - 2));

  const xAtPct = (pct: number) => padLeft + ((pct - -60) / 160) * plotW;
  const yAtIl = (ilPct: number) => padTop + ((0 - ilPct) / Math.abs(minIl)) * plotH;

  const ilPath = curve
    .map(
      (p, i) =>
        `${i === 0 ? "M" : "L"} ${xAtPct(p.priceRatioPct).toFixed(1)} ${yAtIl(
          p.impermanentLossPct
        ).toFixed(1)}`
    )
    .join(" ");

  const active =
    hoverIdx !== null && curve[hoverIdx]
      ? curve[hoverIdx]
      : curve.find((c) => c.priceRatioPct === 20) || curve[Math.floor(curve.length / 2)];

  const leftWallX = xAtPct(-Math.min(60, rangeHalfWidthPct));
  const rightWallX = xAtPct(Math.min(100, rangeHalfWidthPct));

  return (
    <div className="rounded-2xl border border-zinc-800/90 bg-[#0d0d11] p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-100">
            Concentrated IL Risk Curve (±{rangeHalfWidthPct}%)
          </h3>
          <p className="text-[11px] text-zinc-400">
            Shaded amber band = active fee-earning tick zone
          </p>
        </div>
        <div className="text-right font-mono text-[11px] tabular-nums">
          <div className="text-zinc-300">
            Shock:{" "}
            <strong className="text-amber-300">
              {active.priceRatioPct >= 0 ? "+" : ""}
              {active.priceRatioPct}%
            </strong>
          </div>
          <div className="text-rose-400 font-semibold">
            IL: {active.impermanentLossPct.toFixed(2)}% (${active.impermanentLossUsd.toFixed(1)})
          </div>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-48 select-none overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Shaded active CLMM tick zone */}
        <rect
          x={leftWallX}
          y={padTop}
          width={Math.max(4, rightWallX - leftWallX)}
          height={plotH}
          fill="rgba(245, 158, 11, 0.09)"
          stroke="rgba(245, 158, 11, 0.35)"
          strokeDasharray="3 3"
        />

        {[0, minIl * 0.5, minIl].map((val, idx) => {
          const y = yAtIl(val);
          return (
            <g key={idx}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#1f1f26"
                strokeDasharray="2 2"
              />
              <text
                x={width - padRight + 5}
                y={y + 3}
                fill="#71717a"
                fontSize="9.5"
                fontFamily="monospace"
              >
                {val.toFixed(0)}%
              </text>
            </g>
          );
        })}

        {/* Current spot 0% vertical line */}
        <line
          x1={xAtPct(0)}
          y1={padTop}
          x2={xAtPct(0)}
          y2={height - padBottom}
          stroke="#52525b"
          strokeWidth={1}
        />

        {/* IL Curve */}
        <path d={ilPath} fill="none" stroke="#fb7185" strokeWidth={2.3} />

        {curve.map((pt, i) => {
          const stepW = plotW / curve.length;
          return (
            <rect
              key={i}
              x={padLeft + i * stepW}
              y={0}
              width={stepW + 1}
              height={height}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
            />
          );
        })}

        {[-60, -30, 0, 30, 60, 100].map((pct) => (
          <text
            key={pct}
            x={xAtPct(pct)}
            y={height - 6}
            textAnchor="middle"
            fill="#71717a"
            fontSize="9.5"
            fontFamily="monospace"
          >
            {pct > 0 ? `+${pct}%` : `${pct}%`}
          </text>
        ))}
      </svg>
    </div>
  );
}
