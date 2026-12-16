import exhibitJson from "@/data/exhibit.json";
import manifestJson from "@/data/manifest.json";
import { exhibitSchema, manifestSchema, type Exhibit, type Figure, type Manifest, type ModelKey } from "./schema";

// Validated once at build time; a schema failure stops the build instead of rendering bad numbers.
export const exhibit: Exhibit = exhibitSchema.parse(exhibitJson);
export const manifest: Manifest = manifestSchema.parse(manifestJson);

const figureById = new Map(exhibit.figures.map((f) => [f.id, f]));

export function figure(id: string): Figure {
  const f = figureById.get(id);
  if (!f) throw new Error(`figure ${id} missing from exhibit.json`);
  return f;
}

export const MODEL: Record<ModelKey, { label: string; short: string; symbol: string; color: string; ink: string }> = {
  vmunet: { label: "VM-UNet", short: "VM-UNet", symbol: "●", color: "var(--color-mamba)", ink: "var(--color-mamba-ink)" },
  vit: { label: "ViT-B/16 2D UNETR", short: "ViT", symbol: "■", color: "var(--color-vit)", ink: "var(--color-vit-ink)" },
};
