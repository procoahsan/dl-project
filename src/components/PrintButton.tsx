"use client";

import type { ReactNode } from "react";

export default function PrintButton({ children }: { children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex min-h-11 items-center gap-2 rounded border border-ink px-4 text-sm font-medium hover:bg-ink hover:text-canvas"
    >
      {children}
    </button>
  );
}
