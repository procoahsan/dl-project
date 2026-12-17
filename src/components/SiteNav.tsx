"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, MonitorPlay, X } from "lucide-react";
import { CHAPTERS } from "./ui";
import { ScrollProgress } from "./motion";
import ThemeToggle from "./ThemeToggle";

function isTyping(el: EventTarget | null) {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable || el.getAttribute("role") === "slider";
}

export default function SiteNav() {
  const [present, setPresent] = useState<number | null>(null);
  const [current, setCurrent] = useState<string>("finding");

  // Apply presentation state to the document: the same sections, one visible at a time.
  useEffect(() => {
    const root = document.documentElement;
    const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-chapter]"));
    if (present === null) {
      delete root.dataset.present;
      sections.forEach((s) => s.removeAttribute("data-active"));
      return;
    }
    root.dataset.present = "";
    sections.forEach((s, i) => (i === present ? s.setAttribute("data-active", "") : s.removeAttribute("data-active")));
    window.scrollTo({ top: 0 });
    const id = CHAPTERS[present]?.id;
    const url = new URL(window.location.href);
    url.searchParams.set("present", String(present + 1));
    url.hash = id ?? "";
    window.history.replaceState(null, "", url);
    const heading = document.getElementById(`${id}-title`);
    if (heading) {
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
    }
  }, [present]);

  // Open in presentation mode from a shared link (?present=3).
  useEffect(() => {
    const p = Number(new URLSearchParams(window.location.search).get("present"));
    if (Number.isInteger(p) && p >= 1 && p <= CHAPTERS.length) {
      queueMicrotask(() => setPresent(p - 1));
    }
  }, []);

  const exit = useCallback(() => {
    if (present === null) return;
    const id = CHAPTERS[present]?.id;
    setPresent(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("present");
    window.history.replaceState(null, "", url);
    requestAnimationFrame(() => document.getElementById(id ?? "")?.scrollIntoView());
  }, [present]);
  const go = useCallback((d: number) => setPresent((p) => (p === null ? p : Math.min(CHAPTERS.length - 1, Math.max(0, p + d)))), []);

  useEffect(() => {
    if (present === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return exit();
      if (isTyping(e.target) || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        go(1);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        go(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [present, exit, go]);

  // Highlight the chapter in view (scroll mode only).
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setCurrent(e.target.id);
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    document.querySelectorAll("[data-chapter]").forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []);

  const active = present !== null ? CHAPTERS[present]!.id : current;

  return (
    <>
      <nav aria-label="Sections" className="sticky top-0 z-40 border-b border-rule bg-canvas/95 backdrop-blur-[2px]">
        <ScrollProgress />
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-5 sm:px-8">
          <a href="#finding" className="shrink-0 font-serif text-lg font-semibold" onClick={() => present !== null && setPresent(0)}>
            Mamba <span className="text-muted">vs</span> ViT
          </a>
          <ol className="no-scrollbar -mx-1 flex min-w-0 flex-1 gap-1 overflow-x-auto text-sm">
            {CHAPTERS.map((c, i) => (
              <li key={c.id}>
                <a
                  href={`#${c.id}`}
                  onClick={(e) => {
                    if (present !== null) {
                      e.preventDefault();
                      setPresent(i);
                    }
                  }}
                  aria-current={active === c.id ? "location" : undefined}
                  className={`block whitespace-nowrap rounded px-2 py-1.5 ${active === c.id ? "bg-ink text-canvas" : "text-muted hover:text-ink"}`}
                >
                  <span className="font-mono text-[11px]">{c.n}</span> <span className="hidden md:inline">{c.title}</span>
                </a>
              </li>
            ))}
          </ol>
          <ThemeToggle />
          {present === null ? (
            <button
              type="button"
              onClick={() => setPresent(Math.max(0, CHAPTERS.findIndex((c) => c.id === current)))}
              aria-label="Present"
              className="no-print flex min-h-10 min-w-10 shrink-0 items-center justify-center gap-2 rounded border border-ink px-2.5 text-sm font-medium hover:bg-ink hover:text-canvas sm:px-3"
            >
              <MonitorPlay size={16} aria-hidden="true" /> <span className="hidden sm:inline">Present</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={exit}
              className="flex min-h-10 shrink-0 items-center gap-2 rounded border border-ink px-3 text-sm font-medium"
              aria-label="Exit presentation (Escape)"
            >
              <X size={16} aria-hidden="true" /> Exit
            </button>
          )}
        </div>
      </nav>

      {present !== null ? (
        <div className="present-bar fixed inset-x-0 bottom-0 z-40 border-t border-rule bg-canvas/95" role="region" aria-label="Presentation controls">
          <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-5 sm:px-8">
            <button
              type="button"
              onClick={() => go(-1)}
              disabled={present === 0}
              className="flex min-h-10 items-center gap-1 rounded border border-rule px-3 text-sm disabled:opacity-40"
            >
              <ChevronLeft size={16} aria-hidden="true" /> Previous
            </button>
            <div className="flex-1">
              <div
                className="h-1 w-full overflow-hidden rounded bg-faint"
                role="progressbar"
                aria-valuemin={1}
                aria-valuemax={CHAPTERS.length}
                aria-valuenow={present + 1}
                aria-label="Chapter progress"
              >
                <div className="h-full bg-ink transition-[width] duration-300" style={{ width: `${((present + 1) / CHAPTERS.length) * 100}%` }} />
              </div>
              <p className="mt-1 text-center font-mono text-[11px] text-muted" aria-live="polite">
                {present + 1} / {CHAPTERS.length} · {CHAPTERS[present]!.title} · ← → to move, Esc to exit
              </p>
            </div>
            <button
              type="button"
              onClick={() => go(1)}
              disabled={present === CHAPTERS.length - 1}
              className="flex min-h-10 items-center gap-1 rounded border border-rule px-3 text-sm disabled:opacity-40"
            >
              Next <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
