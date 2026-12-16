"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { STEPS, type Block, type Diagram } from "@/lib/architecture";
import type { Figure, ModelKey } from "@/lib/schema";

const LIGHT: Record<ModelKey, string> = { vmunet: "#63bdb4", vit: "#f2925a" };
const NAME: Record<ModelKey, string> = { vmunet: "VM-UNet", vit: "ViT-B/16 2D UNETR" };

function useInView<T extends Element>(ref: React.RefObject<T | null>) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(!!e?.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return inView;
}

function center(b: Block) {
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

function UDiagram({
  m,
  d,
  step,
  selected,
  onSelect,
  input,
  output,
  width,
  height,
}: {
  m: ModelKey;
  d: Diagram;
  step: number;
  selected: string | null;
  onSelect: (id: string) => void;
  input: Figure;
  output: Figure;
  width: number;
  height: number;
}) {
  const reduce = useReducedMotion();
  const byId = useMemo(() => new Map(d.blocks.map((b) => [b.id, b])), [d]);
  const col = LIGHT[m];
  const active = d.links.filter((l) => l.step === step);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="group" aria-label={`${NAME[m]} diagram, step ${step + 1} of ${STEPS}`}>
      {d.links.map((l, i) => {
        const a = byId.get(l.from)!;
        const b = byId.get(l.to)!;
        const p = center(a);
        const q = center(b);
        const on = l.step === step;
        const done = l.step < step;
        const path = l.skip ? `M${p.x},${p.y} C${p.x},${(p.y + q.y) / 2} ${q.x},${(p.y + q.y) / 2} ${q.x},${q.y}` : `M${p.x},${p.y} L${q.x},${q.y}`;
        return (
          <path
            key={i}
            d={path}
            fill="none"
            stroke={on ? col : done ? "#5d6b70" : "#2f3b40"}
            strokeWidth={on ? 2.5 : 1.25}
            strokeDasharray={l.skip ? "5 4" : undefined}
          />
        );
      })}
      {d.blocks.map((b) => {
        const on = b.step === step;
        const done = b.step < step;
        const sel = selected === b.id;
        return (
          <g
            key={b.id}
            role="button"
            tabIndex={0}
            aria-pressed={sel}
            aria-label={`${b.label}, tensor ${b.shape}. ${b.purpose}`}
            onClick={() => onSelect(b.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(b.id);
              }
            }}
            className="cursor-pointer outline-none [&:focus-visible>rect]:stroke-white"
          >
            <rect
              x={b.x}
              y={b.y}
              width={b.w}
              height={b.h}
              rx={b.kind === "skip" ? 18 : 4}
              fill={on ? col : done ? "#1f2a2e" : "#151d20"}
              stroke={sel ? "#ffffff" : on ? col : done ? "#4c5a5f" : "#2a3539"}
              strokeWidth={sel ? 2 : 1}
              style={{ transition: reduce ? "none" : "fill 250ms, stroke 250ms" }}
            />
            <text x={b.x + 8} y={b.y + (b.kind === "skip" ? 15 : 18)} fontSize={12.5} fontWeight={600} fill={on ? "#0f1518" : "#e6ebe9"}>
              {b.label}
            </text>
            <text x={b.x + 8} y={b.y + (b.kind === "skip" ? 29 : 35)} fontSize={10.5} fontFamily="var(--font-mono)" fill={on ? "#0f1518" : "#9fb0b4"}>
              {b.shape}
            </text>
          </g>
        );
      })}
      {/* Shared input and the model's own saved prediction (genuine exported panels). */}
      {(() => {
        const inb = byId.get("in")!;
        const outb = byId.get("out")!;
        const s = 46;
        return (
          <>
            <image href={input.src} x={inb.x + inb.w + 6} y={inb.y} width={s} height={s} preserveAspectRatio="xMidYMid slice" aria-hidden="true" />
            {step >= STEPS - 1 ? (
              <motion.image
                href={output.src}
                x={outb.x + outb.w + 6}
                y={outb.y - 4}
                width={s + 8}
                height={s + 8}
                initial={{ opacity: reduce ? 1 : 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.35 }}
                aria-label={`${NAME[m]} saved prediction outline (red) against ground truth (green)`}
              />
            ) : (
              <rect x={outb.x + outb.w + 6} y={outb.y - 4} width={s + 8} height={s + 8} fill="none" stroke="#2f3b40" strokeDasharray="3 3" />
            )}
          </>
        );
      })()}
      {/* Moving pulse along the active links. */}
      {!reduce
        ? active.map((l, i) => {
            const p = center(byId.get(l.from)!);
            const q = center(byId.get(l.to)!);
            return (
              <motion.circle
                key={`${step}-${i}`}
                r={4.5}
                fill="#ffffff"
                initial={{ cx: p.x, cy: p.y, opacity: 0.9 }}
                animate={{ cx: q.x, cy: q.y, opacity: 0 }}
                transition={{ duration: 0.9, ease: "easeInOut" }}
              />
            );
          })
        : null}
    </svg>
  );
}

function Detail({ m, b }: { m: ModelKey; b: Block }) {
  return (
    <div className="rounded border border-stage-line p-4" aria-live="polite">
      <p className="text-xs uppercase tracking-wide" style={{ color: LIGHT[m] }}>
        {NAME[m]} · step {b.step + 1}
      </p>
      <p className="mt-1 font-semibold">{b.label}</p>
      <p className="mt-1 font-mono text-xs text-[#b9c6c9]">tensor {b.shape}</p>
      <p className="mt-2 text-sm leading-relaxed text-[#d3dbda]">{b.purpose}</p>
      <p className="mt-2 font-mono text-xs text-[#9fb0b4]">
        code: {b.code} · {b.paper}
      </p>
    </div>
  );
}

export default function ArchitectureLab({
  diagrams,
  input,
  outputs,
}: {
  diagrams: Record<ModelKey, Diagram>;
  input: Figure;
  outputs: Record<ModelKey, Figure>;
}) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [sel, setSel] = useState<{ m: ModelKey; id: string } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const running = playing && inView;

  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  }, [step]);
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => {
      const next = stepRef.current + 1;
      if (next >= STEPS - 1) setPlaying(false);
      setStep(Math.min(next, STEPS - 1));
    }, 1400);
    return () => window.clearInterval(t);
  }, [running]);

  const go = (s: number) => {
    setSel(null);
    setStep(Math.max(0, Math.min(STEPS - 1, s)));
  };

  const pickBlock = (m: ModelKey) => (id: string) => setSel({ m, id });
  const shown = (m: ModelKey): Block => {
    if (sel?.m === m) return diagrams[m].blocks.find((b) => b.id === sel.id)!;
    return diagrams[m].blocks.find((b) => b.step === step && b.kind !== "skip")!;
  };

  return (
    <div ref={ref} className="stage rounded-md bg-stage p-4 text-stage-text sm:p-8">
      <div className="no-print flex flex-wrap items-center gap-2" role="toolbar" aria-label="Animation controls">
        <button type="button" onClick={() => go(step - 1)} className="grid size-10 place-items-center rounded border border-stage-line hover:border-white" aria-label="Previous step">
          <SkipBack size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => {
            if (step >= STEPS - 1) setStep(0);
            setPlaying((p) => !p);
          }}
          className="flex h-10 items-center gap-2 rounded border border-white px-4 text-sm font-medium"
          aria-label={playing ? "Pause" : "Play"}
        >
          {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />} {playing ? "Pause" : "Play"}
        </button>
        <button type="button" onClick={() => go(step + 1)} className="grid size-10 place-items-center rounded border border-stage-line hover:border-white" aria-label="Next step">
          <SkipForward size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => {
            go(0);
            setPlaying(true);
          }}
          className="flex h-10 items-center gap-1 rounded border border-stage-line px-3 text-sm hover:border-white"
        >
          <RotateCcw size={14} aria-hidden="true" /> Replay
        </button>
        <label className="ml-auto flex min-w-48 flex-1 items-center gap-3 text-sm sm:flex-none">
          <span className="whitespace-nowrap font-mono text-xs text-[#9fb0b4]">
            step {step + 1}/{STEPS}
          </span>
          <input
            type="range"
            min={0}
            max={STEPS - 1}
            value={step}
            onChange={(e) => {
              setPlaying(false);
              go(Number(e.target.value));
            }}
            className="w-full accent-white"
            aria-label="Animation step"
          />
        </label>
      </div>

      <div className="mt-6 space-y-10">
        {(["vmunet", "vit"] as const).map((m) => (
          <div key={m} className="grid gap-4">
            <div className="min-w-0">
              <h3 className="font-sans text-sm font-semibold" style={{ color: LIGHT[m] }}>
                {m === "vmunet" ? "●" : "■"} {NAME[m]}
              </h3>
              <div className="mt-2 overflow-x-auto">
                <div className="min-w-[600px]">
                  <UDiagram
                    m={m}
                    d={diagrams[m]}
                    step={step}
                    selected={sel?.m === m ? sel.id : null}
                    onSelect={pickBlock(m)}
                    input={input}
                    output={outputs[m]}
                    width={970}
                    height={440}
                  />
                </div>
              </div>
              <ul className="mt-2 space-y-1 text-xs text-[#b9c6c9]">
                {diagrams[m].notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </div>
            <div className="max-w-2xl">
              <Detail m={m} b={shown(m)} />
            </div>
          </div>
        ))}
      </div>
      <p className="mt-6 text-xs text-[#9fb0b4]">
        Select any block (click, or Tab then Enter) for its tensor shape, purpose and code symbol. The input thumbnail and the final masks are the saved figures for
        ISIC_0014347; the masks stay visible while paused at the last step. Animation pauses automatically when this panel is off screen.
      </p>
    </div>
  );
}
