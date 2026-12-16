"use client";

export const CASE_EVENT = "exhibit:select-case";

/** Select a case anywhere on the page, update the shareable URL and bring the explorer into view. */
export function selectCase(id: string, scroll = true) {
  const url = new URL(window.location.href);
  url.searchParams.set("case", id);
  if (scroll) url.hash = "cases";
  window.history.replaceState(null, "", url);
  window.dispatchEvent(new CustomEvent<string>(CASE_EVENT, { detail: id }));
  if (scroll) document.getElementById("cases")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

export function caseFromUrl(): string | null {
  const id = new URLSearchParams(window.location.search).get("case");
  return id && /^ISIC_\d{7}$/.test(id) ? id : null;
}
