import type { ReactNode } from "react";
import { MODEL } from "@/lib/data";
import { InShort, Reveal } from "./motion";
import type { Figure, ModelKey } from "@/lib/schema";

export const CHAPTERS = [
  { id: "finding", n: "01", title: "Finding" },
  { id: "cases", n: "02", title: "Cases" },
  { id: "architecture", n: "03", title: "Architecture" },
  { id: "protocol", n: "04", title: "Protocol" },
  { id: "results", n: "05", title: "Results" },
  { id: "explainability", n: "06", title: "Explainability" },
  { id: "conclusion", n: "07", title: "Conclusion" },
] as const;

export function Section({
  id,
  kicker,
  title,
  lede,
  inShort,
  children,
  className = "",
}: {
  id: (typeof CHAPTERS)[number]["id"];
  kicker?: string;
  title: ReactNode;
  lede?: ReactNode;
  inShort?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const ch = CHAPTERS.find((c) => c.id === id)!;
  return (
    <section id={id} data-chapter={id} aria-labelledby={`${id}-title`} className={`relative border-t border-rule py-16 sm:py-24 ${className}`}>
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <Reveal>
          <div className="flex items-baseline gap-4">
            <span aria-hidden="true" className="font-serif text-5xl leading-none text-rule sm:text-7xl">
              {ch.n}
            </span>
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-muted">
              <a href={`#${id}`} className="hover:text-ink" aria-label={`Link to section ${ch.n} ${ch.title}`}>
                Chapter {ch.n}
              </a>{" "}
              · {kicker ?? ch.title}
            </p>
          </div>
          <h2 id={`${id}-title`} className="mt-4 max-w-3xl text-3xl leading-tight sm:text-[2.6rem]">
            {title}
          </h2>
          {lede ? <div className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">{lede}</div> : null}
        </Reveal>
        {inShort ? <InShort>{inShort}</InShort> : null}
        <Reveal delay={0.15} y={24}>
          <div className="mt-10">{children}</div>
        </Reveal>
      </div>
    </section>
  );
}

/** First use of a technical term: the term plus a one-sentence definition. */
export function Term({ children, def }: { children: ReactNode; def: string }) {
  return (
    <span>
      <dfn className="font-semibold not-italic">{children}</dfn>
      <span className="text-muted"> ({def})</span>
    </span>
  );
}

export function ModelName({ m, short = false, className = "" }: { m: ModelKey; short?: boolean; className?: string }) {
  return (
    <span className={`whitespace-nowrap font-medium ${className}`} style={{ color: MODEL[m].ink }}>
      <span aria-hidden="true" className="mr-1 text-[0.8em]">
        {MODEL[m].symbol}
      </span>
      {short ? MODEL[m].short : MODEL[m].label}
    </span>
  );
}

export function Note({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`max-w-2xl text-sm leading-relaxed text-muted ${className}`}>{children}</p>;
}

export function Img({ f, alt, className = "", priority = false }: { f: Figure; alt: string; className?: string; priority?: boolean }) {
  return (
    // Plain <img>: assets are pre-optimised WebP files with known intrinsic sizes (no layout shift).
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={f.src}
      width={f.width}
      height={f.height}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      className={`block h-auto max-w-full ${className}`}
    />
  );
}

export function SourceTag({ children }: { children: ReactNode }) {
  return <p className="mt-2 break-all font-mono text-[11px] leading-snug text-muted">Source: {children}</p>;
}
