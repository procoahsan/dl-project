"use client";

import { Wipe } from "./motion";

import { useState } from "react";
import { useReducedMotion } from "motion/react";

export type MetricRow = { name: string; vmunet: number; vit: number; note?: string };

const W = 640;
const rowH = 40;
const M = { l: 168, r: 70, t: 26, b: 30 };

export default function MetricDotPlot({ rows }: { rows: MetricRow[] }) {
  const [full, setFull] = useState(false);
  const reduce = useReducedMotion();
  const lo = full ? 0 : 80;
  const H = M.t + M.b + rows.length * rowH;
  const x = (v: number) => M.l + ((v - lo) / (100 - lo)) * (W - M.l - M.r);
  const ticks = full ? [0, 20, 40, 60, 80, 100] : [80, 85, 90, 95, 100];
  const tr = reduce ? "none" : "transform 320ms ease-out";
  return (
    <figure>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <figcaption className="text-sm font-semibold">Test-set scores, paired by metric (percent)</figcaption>
        <div className="no-print inline-flex rounded border border-rule p-0.5 text-xs" role="radiogroup" aria-label="Axis range">
          {[false, true].map((f) => (
            <button key={String(f)} type="button" role="radio" aria-checked={full === f} onClick={() => setFull(f)} className={`min-h-8 rounded-sm px-3 ${full === f ? "bg-ink text-canvas" : ""}`}>
              {f ? "Axis 0–100" : "Axis 80–100"}
            </button>
          ))}
        </div>
      </div>
      <Wipe>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={rows.map((r) => `${r.name}: VM-UNet ${r.vmunet.toFixed(2)}, ViT ${r.vit.toFixed(2)}`).join("; ")}>
        <g className="axis">
          {ticks.map((t) => (
            <g key={t} style={{ transform: `translateX(${x(t)}px)`, transition: tr }}>
              <line x1={0} x2={0} y1={M.t - 6} y2={H - M.b} strokeOpacity={0.7} />
              <text x={0} y={H - 10} textAnchor="middle">
                {t}%
              </text>
            </g>
          ))}
        </g>
        {!full ? (
          <text x={M.l} y={12} fontSize={10.5} fill="var(--color-muted)">
            Axis starts at 80%: differences look larger than on a full scale.
          </text>
        ) : null}
        {rows.map((r, i) => {
          const y = M.t + i * rowH + rowH / 2;
          const a = x(r.vmunet);
          const b = x(r.vit);
          return (
            <g key={r.name}>
              <text x={M.l - 12} y={y + 4} textAnchor="end" fontSize={12.5} fill="var(--color-ink)">
                {r.name}
              </text>
              <line x1={Math.min(a, b)} x2={Math.max(a, b)} y1={y} y2={y} stroke="var(--color-rule)" strokeWidth={3} style={{ transition: reduce ? "none" : "all 320ms ease-out" }} />
              <circle r={6} fill="var(--color-mamba)" style={{ transform: `translate(${a}px, ${y}px)`, transition: tr }} />
              <rect x={-5.5} y={-5.5} width={11} height={11} fill="var(--color-vit)" style={{ transform: `translate(${b}px, ${y}px)`, transition: tr }} />
              <text x={W - M.r + 8} y={y + 4} fontSize={11.5} className="tnum" fill="var(--color-ink)">
                {(r.vit - r.vmunet >= 0 ? "+" : "−") + Math.abs(r.vit - r.vmunet).toFixed(2)}
              </text>
            </g>
          );
        })}
        <text x={W - M.r + 8} y={M.t - 8} fontSize={10.5} fill="var(--color-muted)">
          ViT − VM
        </text>
      </svg>
      </Wipe>
    </figure>
  );
}
