"use client";

import { Wipe } from "./motion";

import { useMemo, useState } from "react";
import { useReducedMotion } from "motion/react";
import type { PerImage } from "@/lib/schema";
import { selectCase } from "@/lib/caseBus";

const S = 460;
const M = { l: 44, r: 12, t: 12, b: 40 };

export default function PairScatter({ rows, highlight }: { rows: PerImage[]; highlight: string[] }) {
  const [lo, setLo] = useState(0);
  const [sel, setSel] = useState<string | null>(null);
  const reduce = useReducedMotion();
  const byGap = useMemo(() => [...rows].sort((a, b) => b.vit - b.vmunet - (a.vit - a.vmunet)), [rows]);
  const x = (v: number) => M.l + ((Math.max(v, lo) - lo) / (100 - lo)) * (S - M.l - M.r);
  const y = (v: number) => S - M.b - ((Math.max(v, lo) - lo) / (100 - lo)) * (S - M.t - M.b);
  const ticks = lo === 0 ? [0, 20, 40, 60, 80, 100] : [60, 70, 80, 90, 100];
  const hidden = lo > 0 ? rows.filter((r) => r.vmunet < lo || r.vit < lo).length : 0;
  const cur = sel ? rows.find((r) => r.id === sel) : null;
  const tr = reduce ? "none" : "transform 300ms ease-out";

  const nearest = (px: number, py: number) => {
    let best: PerImage | null = null;
    let d = Infinity;
    for (const r of rows) {
      const dd = (x(r.vmunet) - px) ** 2 + (y(r.vit) - py) ** 2;
      if (dd < d) {
        d = dd;
        best = r;
      }
    }
    return d < 400 ? best : null;
  };

  return (
    <figure>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <figcaption className="text-sm font-semibold">Per-image Dice, all {rows.length} test images</figcaption>
        <div className="no-print inline-flex rounded border border-rule p-0.5 text-xs" role="radiogroup" aria-label="Axis range">
          {[0, 60].map((v) => (
            <button key={v} type="button" role="radio" aria-checked={lo === v} onClick={() => setLo(v)} className={`min-h-8 rounded-sm px-3 ${lo === v ? "bg-ink text-canvas" : ""}`}>
              {v === 0 ? "0–100" : "Zoom 60–100"}
            </button>
          ))}
        </div>
      </div>
      <Wipe>
      <svg
        viewBox={`0 0 ${S} ${S}`}
        className="h-auto w-full max-w-[34rem] cursor-crosshair"
        role="img"
        aria-label={`Scatter plot: each dot is one test image, VM-UNet Dice on the horizontal axis, ViT Dice on the vertical axis. Dots above the diagonal favour ViT.`}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const hit = nearest(((e.clientX - r.left) / r.width) * S, ((e.clientY - r.top) / r.height) * S);
          if (hit) setSel(hit.id);
        }}
      >
        <g className="axis">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={M.t} y2={S - M.b} strokeOpacity={0.5} />
              <line x1={M.l} x2={S - M.r} y1={y(t)} y2={y(t)} strokeOpacity={0.5} />
              <text x={x(t)} y={S - M.b + 16} textAnchor="middle">
                {t}
              </text>
              <text x={M.l - 6} y={y(t) + 4} textAnchor="end">
                {t}
              </text>
            </g>
          ))}
          <text x={(S + M.l) / 2} y={S - 4} textAnchor="middle" style={{ fill: "var(--color-mamba-ink)" }}>
            ● VM-UNet Dice (%)
          </text>
          <text x={12} y={(S - M.b) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(S - M.b) / 2})`} style={{ fill: "var(--color-vit-ink)" }}>
            ■ ViT Dice (%)
          </text>
        </g>
        <line x1={x(lo)} y1={y(lo)} x2={x(100)} y2={y(100)} stroke="var(--color-ink)" strokeWidth={0.8} strokeDasharray="4 3" />
        <text x={x(lo) + 8} y={y(lo + (100 - lo) * 0.1) - 6} fontSize={10.5} fill="var(--color-muted)" transform={`rotate(-45 ${x(lo) + 8} ${y(lo + (100 - lo) * 0.1) - 6})`}>
          equal Dice
        </text>
        {rows.map((r) => {
          const out = r.vmunet < lo || r.vit < lo;
          return (
            <circle
              key={r.id}
              r={2.4}
              cx={0}
              cy={0}
              fill={r.vit > r.vmunet ? "var(--color-vit)" : "var(--color-mamba)"}
              fillOpacity={out ? 0 : 0.5}
              style={{ transform: `translate(${x(r.vmunet)}px, ${y(r.vit)}px)`, transition: tr }}
            />
          );
        })}
        {highlight.concat(sel ? [sel] : []).map((id) => {
          const r = rows.find((q) => q.id === id);
          if (!r || r.vmunet < lo || r.vit < lo) return null;
          return <circle key={`h-${id}`} cx={x(r.vmunet)} cy={y(r.vit)} r={id === sel ? 7 : 5} fill="none" stroke="var(--color-ink)" strokeWidth={id === sel ? 2 : 1.2} />;
        })}
      </svg>
      </Wipe>
      {hidden ? <p className="text-xs text-muted">{hidden} images with a score below {lo}% are hidden in the zoomed view.</p> : null}
      <div className="no-print mt-3 flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Select an image (sorted by gap, ViT advantage first)</span>
          <select value={sel ?? ""} onChange={(e) => setSel(e.target.value || null)} className="h-10 max-w-72 rounded border border-rule bg-paper px-2 font-mono text-xs">
            <option value="">— choose —</option>
            {byGap.map((r) => (
              <option key={r.id} value={r.id}>
                {r.id} {(r.vit - r.vmunet >= 0 ? "+" : "−") + Math.abs(r.vit - r.vmunet).toFixed(2)}
              </option>
            ))}
          </select>
        </label>
        {cur ? (
          <div className="tnum" aria-live="polite">
            <span className="font-mono">{cur.id}</span>: VM-UNet {cur.vmunet.toFixed(2)}%, ViT {cur.vit.toFixed(2)}%{" "}
            <button type="button" onClick={() => selectCase(cur.id)} className="ml-2 min-h-9 rounded border border-ink px-3 hover:bg-ink hover:text-canvas">
              Open in case explorer
            </button>
          </div>
        ) : (
          <p className="text-xs text-muted">Click a dot or use the list. Circled dots are the illustrated cases.</p>
        )}
      </div>
    </figure>
  );
}
