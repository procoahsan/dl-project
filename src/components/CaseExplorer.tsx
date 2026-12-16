"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDownUp, Search } from "lucide-react";
import type { ModelKey, PerImage } from "@/lib/schema";
import { CASE_EVENT, caseFromUrl, selectCase } from "@/lib/caseBus";
import SyncViewer, { type Pane } from "./SyncViewer";
import { ModelName } from "./ui";

export type ShowCase = { id: string; panes: Pane[] };
type SortKey = "gap" | "vmunet" | "vit" | "id";

const PAGE = 20;

export default function CaseExplorer({
  showcases,
  rows,
  examples,
}: {
  showcases: ShowCase[];
  rows: PerImage[];
  examples: { favoursVmunet: string; favoursVit: string };
}) {
  const [sel, setSel] = useState<string>(showcases[0]!.id);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "gap", desc: true });
  const [limit, setLimit] = useState(PAGE);

  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const show = showcases.find((s) => s.id === sel);
  const row = byId.get(sel);

  useEffect(() => {
    const fromUrl = caseFromUrl();
    if (fromUrl && byId.has(fromUrl)) queueMicrotask(() => setSel(fromUrl));
    const on = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (byId.has(id)) setSel(id);
    };
    window.addEventListener(CASE_EVENT, on);
    return () => window.removeEventListener(CASE_EVENT, on);
  }, [byId]);

  const pick = (id: string) => {
    setSel(id);
    selectCase(id, false);
  };

  const sorted = useMemo(() => {
    const needle = q.trim().toUpperCase().replace(/^ISIC_?/, "");
    const f = needle ? rows.filter((r) => r.id.includes(needle)) : rows;
    const val = (r: PerImage) => (sort.key === "gap" ? r.vit - r.vmunet : sort.key === "id" ? 0 : r[sort.key]);
    const out = [...f].sort((a, b) => (sort.key === "id" ? a.id.localeCompare(b.id) : val(a) - val(b)));
    return sort.desc ? out.reverse() : out;
  }, [rows, q, sort]);

  const th = (key: SortKey, label: React.ReactNode, cls = "") => (
    <th scope="col" className={`py-2 font-medium ${cls}`} aria-sort={sort.key === key ? (sort.desc ? "descending" : "ascending") : "none"}>
      <button
        type="button"
        onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : true }))}
        className="inline-flex min-h-8 items-center gap-1 hover:text-ink"
      >
        {label} <ArrowDownUp size={12} aria-hidden="true" className={sort.key === key ? "text-ink" : "opacity-40"} />
      </button>
    </th>
  );

  return (
    <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div>
        <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Illustrated cases">
          {showcases.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={sel === s.id}
              onClick={() => pick(s.id)}
              className={`min-h-10 rounded border px-3 font-mono text-sm ${sel === s.id ? "border-ink bg-ink text-canvas" : "border-rule hover:border-ink"}`}
            >
              {s.id}
            </button>
          ))}
        </div>

        {show ? (
          <SyncViewer caseId={show.id} panes={show.panes} />
        ) : row ? (
          <div className="rounded border border-rule bg-paper p-6" aria-live="polite">
            <p className="font-mono text-sm">{row.id}</p>
            <p className="mt-2 text-sm text-muted">No figure was exported for this test image, so only its saved scores are shown.</p>
            <dl className="mt-4 grid grid-cols-3 gap-4 text-sm">
              <div>
                <dt><ModelName m="vmunet" short /></dt>
                <dd className="tnum text-2xl">{row.vmunet.toFixed(2)}%</dd>
              </div>
              <div>
                <dt><ModelName m="vit" short /></dt>
                <dd className="tnum text-2xl">{row.vit.toFixed(2)}%</dd>
              </div>
              <div>
                <dt className="text-muted">ViT − VM-UNet</dt>
                <dd className="tnum text-2xl">{(row.vit - row.vmunet >= 0 ? "+" : "−") + Math.abs(row.vit - row.vmunet).toFixed(2)}</dd>
              </div>
            </dl>
          </div>
        ) : null}

        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted">
          Each panel is cropped from that model&apos;s own exported explanation figure, with matplotlib&apos;s original colours:{" "}
          <span className="font-medium text-[#1f9d1f]">green</span> is the dermatologist&apos;s outline, <span className="font-medium text-[#e0302a]">red</span> is the
          model&apos;s outline at threshold 0.5. The archives hold composite PNGs, not separate mask layers, so there is no overlay wipe or layer toggle here.
          Dice values come from each run&apos;s <code className="font-mono text-xs">test_per_image_dice.csv</code>, joined by ISIC id.
          {show ? (
            <>
              {" "}
              <a href="#explainability" className="underline decoration-rule underline-offset-2 hover:decoration-ink">
                LIME and SHAP for this case
              </a>
              .
            </>
          ) : null}
        </p>
      </div>

      <div>
        <h3 className="font-sans text-base font-semibold">All {rows.length} test images</h3>
        <p className="mt-1 text-sm text-muted">Saved per-image Dice. Select a row to open it; illustrated cases have figures.</p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <button type="button" onClick={() => pick(examples.favoursVit)} className="min-h-9 rounded border border-rule px-2 hover:border-ink">
            Largest ViT advantage: <span className="font-mono">{examples.favoursVit}</span>
          </button>
          <button type="button" onClick={() => pick(examples.favoursVmunet)} className="min-h-9 rounded border border-rule px-2 hover:border-ink">
            Largest VM-UNet advantage: <span className="font-mono">{examples.favoursVmunet}</span>
          </button>
        </div>
        <label className="mt-3 flex items-center gap-2 rounded border border-rule bg-paper px-3">
          <Search size={14} aria-hidden="true" className="text-muted" />
          <span className="sr-only">Search by ISIC id</span>
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setLimit(PAGE);
            }}
            placeholder="Search ISIC id, e.g. 0014347"
            className="h-10 w-full bg-transparent text-sm outline-none"
          />
        </label>
        <div className="mt-2 max-h-[30rem] overflow-y-auto">
          <table className="tnum w-full text-sm">
            <caption className="sr-only">Per-image Dice for both models, sortable</caption>
            <thead className="sticky top-0 bg-canvas text-left text-xs text-muted">
              <tr className="border-b border-rule">
                {th("id", "ISIC id")}
                {th("vmunet", <ModelName m="vmunet" short />, "text-right")}
                {th("vit", <ModelName m="vit" short />, "text-right")}
                {th("gap", "Gap", "text-right")}
              </tr>
            </thead>
            <tbody>
              {sorted.slice(0, limit).map((r) => {
                const gap = r.vit - r.vmunet;
                const has = showcases.some((s) => s.id === r.id);
                return (
                  <tr key={r.id} className={`border-b border-faint ${sel === r.id ? "bg-faint" : ""}`}>
                    <td className="py-1">
                      <button type="button" onClick={() => pick(r.id)} className="min-h-8 font-mono text-xs underline-offset-2 hover:underline" aria-label={`Open ${r.id}${has ? " (has figure)" : ""}`}>
                        {r.id}
                        {has ? <span className="ml-1 text-muted" aria-hidden="true">◆</span> : null}
                      </button>
                    </td>
                    <td className="text-right">{r.vmunet.toFixed(2)}</td>
                    <td className="text-right">{r.vit.toFixed(2)}</td>
                    <td className="text-right" style={{ color: gap > 0 ? "var(--color-vit-ink)" : "var(--color-mamba-ink)" }}>
                      {(gap >= 0 ? "+" : "−") + Math.abs(gap).toFixed(2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-muted">
          <span aria-live="polite">
            Showing {Math.min(limit, sorted.length)} of {sorted.length}
          </span>
          {limit < sorted.length ? (
            <button type="button" onClick={() => setLimit((l) => l + 50)} className="min-h-9 rounded border border-rule px-3 hover:border-ink">
              Show 50 more
            </button>
          ) : null}
        </div>
        <p className="mt-2 text-xs text-muted">Gap = ViT − VM-UNet in Dice points. ◆ = illustrated case.</p>
      </div>
    </div>
  );
}

export type { ModelKey };
