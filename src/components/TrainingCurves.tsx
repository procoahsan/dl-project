"use client";

import { Wipe } from "./motion";

import { useState } from "react";
import type { ModelKey } from "@/lib/schema";

export type Hist = { epoch: number[]; trainLoss: number[]; valLoss: number[]; valDice: number[]; best: number; label: string };

const COL: Record<ModelKey, string> = { vmunet: "var(--color-mamba)", vit: "var(--color-vit)" };
const W = 720;
const H = 230;
const M = { l: 46, r: 14, t: 14, b: 32 };

function argmax(xs: number[]) {
  let k = 0;
  xs.forEach((v, i) => {
    if (v > xs[k]!) k = i;
  });
  return k;
}

function niceTicks(lo: number, hi: number, n = 5) {
  const step0 = (hi - lo) / n;
  const p = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= step0)!;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}

function Chart({
  title,
  series,
  yLo,
  yHi,
  unit,
  maxEpoch,
  cursor,
  setCursor,
  markers,
}: {
  title: string;
  series: { m: ModelKey; ys: number[]; dashed?: boolean; name: string }[];
  yLo: number;
  yHi: number;
  unit: string;
  maxEpoch: number;
  cursor: number | null;
  setCursor: (e: number | null) => void;
  markers: { m: ModelKey; epoch: number; y?: number; label: string; hollow?: boolean; stop?: boolean; text?: string; row?: number }[];
}) {
  const x = (e: number) => M.l + ((e - 1) / (maxEpoch - 1)) * (W - M.l - M.r);
  const y = (v: number) => M.t + (1 - (v - yLo) / (yHi - yLo)) * (H - M.t - M.b);
  const xt = niceTicks(1, maxEpoch, 6).filter((t) => t >= 1);
  const yt = niceTicks(yLo, yHi, 4);
  return (
    <figure>
      <figcaption className="mb-1 text-sm font-semibold">{title}</figcaption>
      <Wipe>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-pan-y"
        role="img"
        aria-label={`${title}. ${series.map((s) => s.name).join(", ")}. ${markers.map((m) => m.label).join("; ")}.`}
        onPointerMove={(ev) => {
          const r = ev.currentTarget.getBoundingClientRect();
          const px = ((ev.clientX - r.left) / r.width) * W;
          const e = Math.round(1 + ((px - M.l) / (W - M.l - M.r)) * (maxEpoch - 1));
          setCursor(e >= 1 && e <= maxEpoch ? e : null);
        }}
        onPointerLeave={() => setCursor(null)}
      >
        <g className="axis">
          {yt.map((t) => (
            <g key={t}>
              <line x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} strokeOpacity={0.6} />
              <text x={M.l - 6} y={y(t) + 4} textAnchor="end">
                {t}
              </text>
            </g>
          ))}
          {xt.map((t) => (
            <text key={t} x={x(t)} y={H - 12} textAnchor="middle">
              {t}
            </text>
          ))}
          <text x={W - M.r} y={H - 1} textAnchor="end">
            epoch
          </text>
          <text x={4} y={M.t - 2}>
            {unit}
          </text>
        </g>
        {series.map((s) => (
          <polyline
            key={s.name}
            fill="none"
            stroke={COL[s.m]}
            strokeWidth={s.dashed ? 1 : 1.6}
            strokeDasharray={s.dashed ? "4 3" : undefined}
            strokeOpacity={s.dashed ? 0.75 : 1}
            points={s.ys.map((v, i) => `${x(i + 1).toFixed(1)},${y(Math.min(yHi, Math.max(yLo, v))).toFixed(1)}`).join(" ")}
          />
        ))}
        {markers.map((mk) => (
          <g key={mk.label}>
            <title>{mk.label}</title>
            <line
              x1={x(mk.epoch)}
              x2={x(mk.epoch)}
              y1={M.t}
              y2={H - M.b}
              stroke={COL[mk.m]}
              strokeWidth={mk.stop ? 1 : 0.8}
              strokeOpacity={mk.stop ? 0.45 : 1}
              strokeDasharray={mk.hollow || mk.stop ? "1 3" : "3 2"}
            />
            {mk.y !== undefined ? <circle cx={x(mk.epoch)} cy={y(mk.y)} r={4} fill={mk.hollow ? "var(--color-paper)" : COL[mk.m]} stroke={COL[mk.m]} strokeWidth={1.5} /> : null}
            {mk.text ? (
              <text
                x={x(mk.epoch) > W * 0.72 ? x(mk.epoch) - 5 : x(mk.epoch) + 5}
                y={M.t + 11 + (mk.row ?? 0) * 14}
                textAnchor={x(mk.epoch) > W * 0.72 ? "end" : "start"}
                fontSize={11.5}
                fontWeight={mk.stop ? 400 : 600}
                fill={mk.m === "vmunet" ? "var(--color-mamba-ink)" : "var(--color-vit-ink)"}
                fillOpacity={mk.stop ? 0.8 : 1}
              >
                {mk.text}
              </text>
            ) : null}
          </g>
        ))}
        {cursor ? <line x1={x(cursor)} x2={x(cursor)} y1={M.t} y2={H - M.b} stroke="var(--color-ink)" strokeWidth={0.6} /> : null}
      </svg>
      </Wipe>
    </figure>
  );
}

export default function TrainingCurves({ h }: { h: Record<ModelKey, Hist> }) {
  const [cursor, setCursor] = useState<number | null>(null);
  const maxEpoch = Math.max(h.vmunet.epoch.length, h.vit.epoch.length);
  const lossHi = Math.ceil(Math.max(...h.vmunet.trainLoss, ...h.vit.trainLoss, ...h.vmunet.valLoss, ...h.vit.valLoss) * 10) / 10;
  const diceLo = Math.floor(Math.min(...h.vmunet.valDice, ...h.vit.valDice) / 10) * 10;
  const peak = { vmunet: argmax(h.vmunet.valDice) + 1, vit: argmax(h.vit.valDice) + 1 };
  const ms = ["vmunet", "vit"] as const;

  const read = (m: ModelKey, e: number) => {
    const i = e - 1;
    if (i >= h[m].epoch.length) return `${h[m].label}: stopped at ${h[m].epoch.length}`;
    return `${h[m].label} e${e}: train ${h[m].trainLoss[i]!.toFixed(3)}, val ${h[m].valLoss[i]!.toFixed(3)}, val Dice ${h[m].valDice[i]!.toFixed(2)}%`;
  };

  return (
    <div
      tabIndex={0}
      role="group"
      aria-label="Training curves. Use left and right arrow keys to move the epoch cursor."
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          e.stopPropagation();
          const d = e.key === "ArrowRight" ? 1 : -1;
          setCursor((c) => Math.max(1, Math.min(maxEpoch, (c ?? 1) + d * (e.shiftKey ? 10 : 1))));
        }
      }}
      className="rounded"
    >
      <div className="grid gap-8">
        <Chart
          title="Loss (BCE + Dice): validation solid, training dashed"
          series={ms.flatMap((m) => [
            { m, ys: h[m].valLoss, name: `${h[m].label} validation loss` },
            { m, ys: h[m].trainLoss, dashed: true, name: `${h[m].label} training loss` },
          ])}
          yLo={0}
          yHi={lossHi}
          unit="loss"
          maxEpoch={maxEpoch}
          cursor={cursor}
          setCursor={setCursor}
          markers={ms.flatMap((m, i) => [
            {
              m,
              epoch: h[m].best,
              y: h[m].valLoss[h[m].best - 1]!,
              label: `${h[m].label} final model: epoch ${h[m].best}, lowest validation loss`,
              text: `${h[m].label} final model (epoch ${h[m].best})`,
              row: i,
            },
            {
              m,
              epoch: h[m].epoch.length,
              label: `${h[m].label} early stopping ended training at epoch ${h[m].epoch.length}`,
              text: `early stop ${h[m].epoch.length}`,
              stop: true,
              row: i + 2,
            },
          ])}
        />
        <Chart
          title="Validation Dice (pooled pixels)"
          series={ms.map((m) => ({ m, ys: h[m].valDice, name: `${h[m].label} validation Dice` }))}
          yLo={diceLo}
          yHi={100}
          unit="%"
          maxEpoch={maxEpoch}
          cursor={cursor}
          setCursor={setCursor}
          markers={ms.flatMap((m) => [
            { m, epoch: h[m].best, y: h[m].valDice[h[m].best - 1]!, label: `${h[m].label} final model: epoch ${h[m].best}` },
            { m, epoch: h[m].epoch.length, label: `${h[m].label} early stop at epoch ${h[m].epoch.length}`, stop: true },
            { m, epoch: peak[m], y: h[m].valDice[peak[m] - 1]!, label: `${h[m].label} peak validation Dice at epoch ${peak[m]}`, hollow: true },
          ])}
        />
      </div>
      <div className="tnum mt-3 min-h-10 font-mono text-xs text-muted" aria-live="polite">
        {cursor ? (
          <>
            <div>{read("vmunet", cursor)}</div>
            <div>{read("vit", cursor)}</div>
          </>
        ) : (
          <div>Hover, drag or use arrow keys to read exact values. Filled dot = final model (lowest validation loss); faint dotted line = where early stopping ended training; hollow dot = peak validation Dice.</div>
        )}
      </div>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        {ms.map((m) => (
          <div key={m} className="tnum rounded-md border border-rule bg-paper p-4">
            <dt className="font-medium" style={{ color: m === "vmunet" ? "var(--color-mamba-ink)" : "var(--color-vit-ink)" }}>
              {m === "vmunet" ? "●" : "■"} {h[m].label}
            </dt>
            <dd className="text-muted">
              <span className="font-semibold text-ink">Final model: epoch {h[m].best}</span> (lowest validation loss; val Dice {h[m].valDice[h[m].best - 1]!.toFixed(2)}%).
              Training ran {h[m].epoch.length - h[m].best} more epochs without improvement, then early stopping ended it at epoch {h[m].epoch.length}. Peak val Dice {h[m].valDice[peak[m] - 1]!.toFixed(2)}% at epoch {peak[m]}.
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
