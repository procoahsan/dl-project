import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import exhibitJson from "@/data/exhibit.json";
import manifestJson from "@/data/manifest.json";
import { exhibitSchema, manifestSchema } from "@/lib/schema";
import { vitDiagram, vmunetDiagram, STEPS } from "@/lib/architecture";

const ROOT = path.resolve(__dirname, "../..");
const ex = exhibitSchema.parse(exhibitJson);
const man = manifestSchema.parse(manifestJson);
const r2 = (v: number) => Math.round(v * 100) / 100;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe("schema and split", () => {
  it("validates against the TypeScript schema", () => {
    expect(ex.schemaVersion).toBe("1.0.0");
  });
  it("has the expected split, identical across runs", () => {
    expect([ex.split.train, ex.split.val, ex.split.test, ex.split.seed]).toEqual([1634, 182, 778, 42]);
    expect(ex.split.identicalAcrossRuns).toBe(true);
    expect(ex.runs.vmunet.seed).toBe(ex.runs.vit.seed);
  });
  it("has one row per test image, unique, sorted ids", () => {
    const ids = ex.perImage.map((r) => r.id);
    expect(ids).toHaveLength(ex.split.test);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(ids);
  });
  it("rejects duplicate or malformed ids and fraction units", () => {
    const bad = structuredClone(exhibitJson) as { perImage: { id: string; vmunet: number; vit: number }[] };
    bad.perImage[0]!.id = "ISIC_1";
    expect(exhibitSchema.safeParse(bad).success).toBe(false);
    const frac = structuredClone(exhibitJson) as { runs: { vit: { metrics: { DSC: number } } } };
    frac.runs.vit.metrics.DSC = 191.7;
    expect(exhibitSchema.safeParse(frac).success).toBe(false);
  });
});

describe("percent units and metrics", () => {
  it("stores scores in percent", () => {
    for (const m of ["vmunet", "vit"] as const) {
      for (const k of ["DSC", "mIoU", "Acc", "Spe", "Sen"] as const) {
        expect(ex.runs[m].metrics[k]).toBeGreaterThan(1);
        expect(ex.runs[m].metrics[k]).toBeLessThanOrEqual(100);
      }
      expect(Math.max(...ex.perImage.map((r) => r[m]))).toBeGreaterThan(1);
    }
  });
  it("matches the regression table", () => {
    const a = ex.runs.vmunet;
    const b = ex.runs.vit;
    expect([a.metrics.DSC, a.metrics.mIoU, a.metrics.Acc, a.metrics.Spe, a.metrics.Sen].map(r2)).toEqual([90.05, 81.9, 95.71, 97.86, 88.11]);
    expect([b.metrics.DSC, b.metrics.mIoU, b.metrics.Acc, b.metrics.Spe, b.metrics.Sen].map(r2)).toEqual([91.7, 84.68, 96.39, 98.05, 90.52]);
    expect([a.bestEpoch, a.epochsTrained, b.bestEpoch, b.epochsTrained]).toEqual([63, 113, 199, 249]);
    expect([r2(a.paramsM), r2(b.paramsM), r2(a.flopsG), r2(b.flopsG)]).toEqual([27.43, 87.69, 13.54, 52.84]);
  });
  it("treats mIoU as foreground IoU of the pooled counts: IoU = D / (2 - D)", () => {
    for (const m of ["vmunet", "vit"] as const) {
      const d = ex.runs[m].metrics.DSC / 100;
      expect(ex.runs[m].metrics.mIoU / 100).toBeCloseTo(d / (2 - d), 9);
    }
  });
  it("recomputes per-image aggregation from the joined rows", () => {
    expect(r2(mean(ex.perImage.map((r) => r.vmunet)))).toBe(89.54);
    expect(r2(mean(ex.perImage.map((r) => r.vit)))).toBe(90.73);
    expect(mean(ex.perImage.map((r) => r.vmunet))).toBeCloseTo(ex.paired.meanVmunet, 9);
  });
  it("best epoch is the minimum validation loss and histories are consecutive", () => {
    for (const m of ["vmunet", "vit"] as const) {
      const h = ex.runs[m].history;
      expect(h.epoch).toEqual(h.epoch.map((_, i) => i + 1));
      const min = Math.min(...h.valLoss);
      expect(h.valLoss.indexOf(min) + 1).toBe(ex.runs[m].bestEpoch);
      expect(h.epoch).toHaveLength(ex.runs[m].epochsTrained);
    }
  });
});

describe("paired statistics", () => {
  it("matches the Python recomputation and the expected values", () => {
    const diff = ex.perImage.map((r) => r.vit - r.vmunet);
    expect(mean(diff)).toBeCloseTo(ex.paired.meanDiff, 9);
    expect(ex.paired.meanDiff).toBeCloseTo(1.19057, 5);
    expect(ex.paired.ciLow).toBeCloseTo(0.5406, 4);
    expect(ex.paired.ciHigh).toBeCloseTo(1.8695, 4);
    expect(ex.paired.wilcoxonP).toBeCloseTo(0.000293, 6);
    expect([diff.filter((d) => d > 0).length, diff.filter((d) => d < 0).length, diff.filter((d) => d === 0).length]).toEqual([430, 348, 0]);
    expect([ex.paired.vitBetter, ex.paired.vmunetBetter, ex.paired.ties]).toEqual([430, 348, 0]);
    expect(ex.paired.nBoot).toBe(5000);
  });
  it("keeps the global gap separate and derives the cost reductions", () => {
    expect(ex.globalGap).toBeCloseTo(ex.runs.vit.metrics.DSC - ex.runs.vmunet.metrics.DSC, 12);
    expect(r2(ex.globalGap)).toBe(1.65);
    expect(Math.round(ex.derived.paramsFewerPct)).toBe(69);
    expect(Math.round(ex.derived.flopsFewerPct)).toBe(74);
  });
  it("example cases favour each model", () => {
    const by = new Map(ex.perImage.map((r) => [r.id, r]));
    const v = by.get(ex.examples.favoursVit)!;
    const m = by.get(ex.examples.favoursVmunet)!;
    expect(v.vit).toBeGreaterThan(v.vmunet);
    expect(m.vmunet).toBeGreaterThan(m.vit);
  });
});

describe("no run mixing", () => {
  it("XAI rows cover the same ids for both models and match each run's per-image Dice", () => {
    const by = new Map(ex.perImage.map((r) => [r.id, r]));
    expect(ex.xai.rows.vmunet.map((r) => r.id)).toEqual(ex.xai.ids);
    expect(ex.xai.rows.vit.map((r) => r.id)).toEqual(ex.xai.ids);
    for (const m of ["vmunet", "vit"] as const) {
      for (const r of ex.xai.rows[m]) expect(r.dice * 100).toBeCloseTo(by.get(r.id)![m], 2);
    }
  });
  it("uses no excluded cross-model member", () => {
    for (const m of ["vmunet", "vit"] as const) {
      const used = Object.keys(man.archiveMembersUsed[m]!);
      for (const bad of ["paired_test.json", "fair_paired_test.json", "fair_comparison_accuracy.csv", "comparison_accuracy.csv", "xai/xai_summary_vmunet_vs_vit.csv"]) {
        expect(used).not.toContain(bad);
      }
    }
    for (const f of ex.figures) {
      const zipName = f.source.split(":")[0]!;
      expect(zipName.startsWith(f.model === "vmunet" ? "vmunet_isic18_fair_results" : "vit_isic18_results")).toBe(true);
    }
  });
  it("each showcase panel comes from its own model's archive", () => {
    for (const c of ex.cases) {
      for (const m of ["vmunet", "vit"] as const) {
        const f = ex.figures.find((g) => g.id === c[m].panel)!;
        expect(f.model).toBe(m);
        expect(f.caseId).toBe(c.id);
      }
    }
  });
});

describe("figure links and public assets", () => {
  it("every figure referenced exists on disk with the recorded size", () => {
    for (const f of ex.figures) {
      const p = path.join(ROOT, "public", f.src);
      expect(existsSync(p), f.src).toBe(true);
      expect(statSync(p).size).toBe(f.bytes);
    }
  });
  it("every figure id referenced in the data resolves", () => {
    const ids = new Set(ex.figures.map((f) => f.id));
    const refs = [
      ...ex.cases.flatMap((c) => [c.input, c.vmunet.panel, c.vmunet.legend, c.vmunet.explain, c.vit.panel, c.vit.legend, c.vit.explain]),
      ex.xai.deletionFigure,
      ex.internalMaps.figure,
      ex.galleries.vmunet.figure,
      ex.galleries.vit.figure,
      "augmentation-samples",
    ];
    for (const r of refs) expect(ids.has(r), r).toBe(true);
    expect(man.figures.map((f) => f.id).sort()).toEqual([...ids].sort());
  });
  it("public/ holds no archives, checkpoints, notebooks or raw data", () => {
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
    const files = walk(path.join(ROOT, "public"));
    for (const f of files) expect(/\.(zip|pth|pt|ckpt|ipynb|pdf|npy|pkl)$/i.test(f), f).toBe(false);
    expect(files.filter((f) => f.endsWith(".csv")).map((f) => path.basename(f))).toEqual(["paired_dice.csv"]);
  });
  it("the downloadable CSV equals the data", () => {
    const lines = readFileSync(path.join(ROOT, "public/data/paired_dice.csv"), "utf8").trim().split(/\r?\n/);
    expect(lines[0]).toBe("id,dice_vmunet_pct,dice_vit_pct,vit_minus_vmunet_pts");
    expect(lines).toHaveLength(ex.perImage.length + 1);
    const [id, a, b] = lines[1]!.split(",");
    expect(id).toBe(ex.perImage[0]!.id);
    expect(Number(a)).toBe(ex.perImage[0]!.vmunet);
    expect(Number(b)).toBe(ex.perImage[0]!.vit);
  });
});

describe("architecture diagrams use notebook dimensions", () => {
  it("VM-UNet hierarchy and ViT token grid", () => {
    const v = vmunetDiagram(ex.architecture.vmunet);
    expect(v.notes[0]).toContain("64×64 → 32×32 → 16×16 → 8×8");
    expect(v.blocks.find((b) => b.id === "pe")!.shape).toBe("64×64×96");
    const t = vitDiagram(ex.architecture.vit);
    expect(t.blocks.find((b) => b.id === "pe")!.shape).toBe("257×768");
    expect(ex.architecture.vit.taps).toEqual([3, 6, 9, 12]);
    for (const d of [v, t]) {
      const steps = new Set(d.blocks.map((b) => b.step));
      expect(steps.size).toBe(STEPS);
      const ids = new Set(d.blocks.map((b) => b.id));
      for (const l of d.links) expect(ids.has(l.from) && ids.has(l.to)).toBe(true);
    }
  });
});
