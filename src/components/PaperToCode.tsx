"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

type Row = { topic: string; paper: string; code: string };

export default function PaperToCode({ rows }: { rows: { vit: Row[]; vmunet: Row[] } }) {
  const [view, setView] = useState<"paper" | "code">("code");
  const reduce = useReducedMotion();
  return (
    <div>
      <div className="inline-flex rounded border border-ink p-0.5 text-sm" role="radiogroup" aria-label="Show paper design or notebook implementation">
        {(["paper", "code"] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={view === v}
            onClick={() => setView(v)}
            className={`min-h-9 rounded-sm px-4 ${view === v ? "bg-ink text-canvas" : ""}`}
          >
            {v === "paper" ? "Original paper" : "This notebook"}
          </button>
        ))}
      </div>
      <div className="mt-5 grid gap-8 md:grid-cols-2">
        {(["vit", "vmunet"] as const).map((m) => (
          <div key={m}>
            <h4 className="font-sans text-sm font-semibold" style={{ color: m === "vit" ? "var(--color-vit-ink)" : "var(--color-mamba-ink)" }}>
              {m === "vit" ? "■ UNETR (Hatamizadeh et al., 2022) → ViT-B/16 2D UNETR" : "● VM-UNet (Ruan et al.) → this VM-UNet run"}
            </h4>
            <dl className="mt-2 divide-y divide-faint border-y border-rule text-sm">
              {rows[m].map((r) => (
                <div key={r.topic} className="grid grid-cols-[7.5rem_1fr] gap-3 py-2">
                  <dt className="text-muted">{r.topic}</dt>
                  <dd className="relative">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={view}
                        className="block"
                        initial={{ opacity: 0, y: reduce ? 0 : 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: reduce ? 0 : 0.2 }}
                      >
                        {view === "paper" ? r.paper : r.code}
                      </motion.span>
                    </AnimatePresence>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </div>
  );
}
