"use client";

import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import type { Figure, ModelKey } from "@/lib/schema";
import { ModelName } from "./ui";

export type Pane = { model: ModelKey; panel: Figure; legend: Figure; dice: number };

const MAX = 4;

/** Two composite panels shown side by side with one shared zoom and pan (no invented layers). */
export default function SyncViewer({ caseId, panes, compact = false }: { caseId: string; panes: Pane[]; compact?: boolean }) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 }); // fraction of panel size, centre offset
  const drag = useRef<{ x: number; y: number; px: number; py: number; w: number } | null>(null);
  const reduce = useReducedMotion();

  const clamp = useCallback((p: { x: number; y: number }, z: number) => {
    const lim = (1 - 1 / z) / 2;
    return { x: Math.max(-lim, Math.min(lim, p.x)), y: Math.max(-lim, Math.min(lim, p.y)) };
  }, []);
  const setZ = (z: number) => {
    const nz = Math.max(1, Math.min(MAX, z));
    setZoom(nz);
    setPan((p) => clamp(p, nz));
  };
  const reset = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (zoom === 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y, w: e.currentTarget.clientWidth };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    setPan(clamp({ x: d.px - (e.clientX - d.x) / (d.w * zoom), y: d.py - (e.clientY - d.y) / (d.w * zoom) }, zoom));
  };
  const onUp = () => (drag.current = null);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = 0.05;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (e.key in moves && zoom > 1) {
      e.preventDefault();
      e.stopPropagation();
      const [dx, dy] = moves[e.key]!;
      setPan((p) => clamp({ x: p.x + dx, y: p.y + dy }, zoom));
    } else if (e.key === "+" || e.key === "=") setZ(zoom + 0.5);
    else if (e.key === "-") setZ(zoom - 0.5);
    else if (e.key === "0") reset();
  };

  const transform = `scale(${zoom}) translate(${-pan.x * 100}%, ${-pan.y * 100}%)`;

  return (
    <div>
      <div className={`grid grid-cols-2 ${compact ? "gap-3" : "gap-3 sm:gap-6"}`}>
        {panes.map((p) => (
          <figure key={p.model} className="min-w-0">
            <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
              <ModelName m={p.model} short={compact} className="text-sm" />
              <span className="tnum text-sm">
                Dice <strong className="text-base">{p.dice.toFixed(2)}%</strong>
              </span>
            </figcaption>
            <div
              className={`relative aspect-square touch-none overflow-hidden bg-faint ${zoom > 1 ? "cursor-grab active:cursor-grabbing" : ""}`}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onKeyDown={onKey}
              tabIndex={0}
              role="group"
              aria-label={`${p.model === "vmunet" ? "VM-UNet" : "ViT"} saved prediction for ${caseId}. Plus and minus keys zoom, arrow keys pan, 0 resets.`}
            >
              <AnimatePresence initial={false} mode="popLayout">
                <motion.div
                  key={caseId}
                  className="absolute inset-0"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduce ? 0 : 0.3 }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.panel.src}
                    width={p.panel.width}
                    height={p.panel.height}
                    alt={`${caseId}: dermoscopy image with ground-truth outline in green and ${p.model === "vmunet" ? "VM-UNet" : "ViT"} predicted outline in red, Dice ${p.dice.toFixed(2)} percent.`}
                    draggable={false}
                    className="h-full w-full select-none"
                    style={{ transform, transformOrigin: "50% 50%", transition: reduce ? "none" : "transform 220ms ease-out" }}
                  />
                </motion.div>
              </AnimatePresence>
            </div>
            {!compact ? (
              <div className="mt-2">
                <p className="mb-1 text-[11px] uppercase tracking-wide text-muted">Original legend from the exported figure</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.legend.src} width={p.legend.width} height={p.legend.height} alt={`Original title: ${p.model === "vmunet" ? "GT (green) vs VM-UNet (red)" : "ViT-B/16: GT green, prediction red"}`} className="h-6 w-auto max-w-full" />
              </div>
            ) : null}
          </figure>
        ))}
      </div>
      <div className="no-print mt-3 flex flex-wrap items-center gap-2 text-sm" role="toolbar" aria-label="Zoom controls (apply to both panels)">
        <button type="button" onClick={() => setZ(zoom - 0.5)} disabled={zoom <= 1} className="grid size-10 place-items-center rounded border border-rule disabled:opacity-40" aria-label="Zoom out">
          <Minus size={16} aria-hidden="true" />
        </button>
        <label className="flex items-center gap-2">
          <span className="sr-only">Zoom level</span>
          <input type="range" min={1} max={MAX} step={0.25} value={zoom} onChange={(e) => setZ(Number(e.target.value))} className="w-28 accent-ink" />
        </label>
        <button type="button" onClick={() => setZ(zoom + 0.5)} disabled={zoom >= MAX} className="grid size-10 place-items-center rounded border border-rule disabled:opacity-40" aria-label="Zoom in">
          <Plus size={16} aria-hidden="true" />
        </button>
        <button type="button" onClick={reset} className="flex h-10 items-center gap-1 rounded border border-rule px-3" aria-label="Reset zoom">
          <RotateCcw size={14} aria-hidden="true" /> Reset
        </button>
        <span className="tnum text-muted">{zoom.toFixed(2)}× · linked zoom{zoom > 1 ? ", drag to pan" : ""}</span>
      </div>
    </div>
  );
}
