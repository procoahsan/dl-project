"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";

const N = 8; // toy grid
const C = 22; // cell size
const pad = 6;
const cx = (i: number) => pad + (i % N) * C + C / 2;
const cy = (i: number) => pad + Math.floor(i / N) * C + C / 2;

// The four SS2D orders, as in forward_core(): row-major, column-major, and both reversed.
const rowMajor = Array.from({ length: N * N }, (_, k) => k);
const colMajor = Array.from({ length: N * N }, (_, k) => (k % N) * N + Math.floor(k / N));
const ORDERS = [
  { name: "rows →", seq: rowMajor },
  { name: "columns ↓", seq: colMajor },
  { name: "rows reversed", seq: [...rowMajor].reverse() },
  { name: "columns reversed", seq: [...colMajor].reverse() },
];
const pathOf = (seq: number[]) => seq.map((k, i) => `${i ? "L" : "M"}${cx(k)},${cy(k)}`).join(" ");
const SIZE = pad * 2 + N * C;

export default function MixingConcept() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [dir, setDir] = useState(0);
  const [token, setToken] = useState(27);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(!!e?.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!inView || reduce) return;
    const t = window.setInterval(() => setDir((d) => (d + 1) % 4), 2600);
    return () => window.clearInterval(t);
  }, [inView, reduce]);

  const animate = inView && !reduce;

  return (
    <div ref={ref} className="grid gap-8 md:grid-cols-2">
      <figure>
        <figcaption className="mb-2 text-sm">
          <span className="font-semibold text-mamba-ink">● SS2D: four scan paths</span>{" "}
          <span className="text-muted">(conceptual, 8×8 toy grid)</span>
        </figcaption>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="w-full max-w-xs" role="img" aria-label="Conceptual animation: a selective scan visits every token once along four orders: rows, columns, and both reversed.">
          {rowMajor.map((k) => (
            <rect key={k} x={cx(k) - C / 2 + 1} y={cy(k) - C / 2 + 1} width={C - 2} height={C - 2} fill="var(--color-faint)" />
          ))}
          {ORDERS.map((o, i) => (
            <motion.path
              key={o.name}
              d={pathOf(o.seq)}
              fill="none"
              stroke="var(--color-mamba)"
              strokeWidth={i === dir ? 2 : 0.8}
              strokeOpacity={i === dir ? 0.95 : 0.18}
              initial={false}
              animate={animate && i === dir ? { pathLength: [0, 1] } : { pathLength: 1 }}
              transition={animate && i === dir ? { duration: 2.4, ease: "linear" } : { duration: 0 }}
            />
          ))}
        </svg>
        <div className="mt-2 flex flex-wrap gap-1 text-xs" role="radiogroup" aria-label="Scan direction">
          {ORDERS.map((o, i) => (
            <button
              key={o.name}
              type="button"
              role="radio"
              aria-checked={dir === i}
              onClick={() => setDir(i)}
              className={`min-h-9 rounded border px-2 ${dir === i ? "border-mamba bg-mamba text-canvas" : "border-rule"}`}
            >
              {o.name}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm text-muted">Each pass carries a running summary from token to token, so the cost grows in step with the number of tokens N (4 passes × N steps).</p>
      </figure>
      <figure>
        <figcaption className="mb-2 text-sm">
          <span className="font-semibold text-vit-ink">■ Self-attention: one token compares with all</span>{" "}
          <span className="text-muted">(conceptual)</span>
        </figcaption>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="w-full max-w-xs" role="img" aria-label="Conceptual: the selected token is connected by a line to every token in the grid, illustrating all-pairs attention.">
          {rowMajor.map((k) => (
            <rect
              key={k}
              x={cx(k) - C / 2 + 1}
              y={cy(k) - C / 2 + 1}
              width={C - 2}
              height={C - 2}
              fill={k === token ? "var(--color-vit)" : "var(--color-faint)"}
              onClick={() => setToken(k)}
              className="cursor-pointer"
            />
          ))}
          {rowMajor.map((k) => (
            <motion.line
              key={`${token}-${k}`}
              x1={cx(token)}
              y1={cy(token)}
              x2={cx(k)}
              y2={cy(k)}
              stroke="var(--color-vit)"
              strokeWidth={0.7}
              initial={animate ? { opacity: 0 } : false}
              animate={{ opacity: 0.45 }}
              transition={{ duration: 0.25, delay: animate ? k * 0.006 : 0 }}
            />
          ))}
        </svg>
        <label className="mt-2 flex items-center gap-2 text-xs text-muted">
          Selected token
          <input type="range" min={0} max={N * N - 1} value={token} onChange={(e) => setToken(Number(e.target.value))} className="w-40 accent-[var(--color-vit)]" />
          <span className="tnum font-mono">#{token}</span>
        </label>
        <p className="mt-2 text-sm text-muted">
          Tap any square (or use the slider) to move the selected token. Every token does this, so the number of comparisons grows with N × N.
        </p>
      </figure>
    </div>
  );
}
