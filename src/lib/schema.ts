import { z } from "zod";

const num = z.number().refine(Number.isFinite, "must be finite");
const pct = num.refine((v) => v >= 0 && v <= 100, "percent expected (0..100)");
const isicId = z.string().regex(/^ISIC_\d{7}$/);

export const MODEL_KEYS = ["vmunet", "vit"] as const;
export type ModelKey = (typeof MODEL_KEYS)[number];

const metrics = z.object({ DSC: pct, mIoU: pct, Acc: pct, Spe: pct, Sen: pct, loss: num });

const run = z.object({
  key: z.enum(MODEL_KEYS),
  label: z.string(),
  runName: z.string(),
  seed: z.number().int(),
  splitMode: z.literal("strict"),
  imgSize: z.number().int(),
  batchSize: z.number().int(),
  lr: num,
  etaMin: num,
  tMax: z.number().int(),
  weightDecay: num,
  betas: z.array(num).length(2),
  threshold: num,
  patience: z.number().int(),
  minEpochs: z.number().int(),
  maxEpochs: z.number().int(),
  useAmp: z.boolean(),
  pretrained: z.string(),
  metrics,
  bestEpoch: z.number().int().positive(),
  epochsTrained: z.number().int().positive(),
  paramsM: num,
  flopsG: num,
  trainHours: num,
  secPerEpochMean: num,
  history: z.object({
    epoch: z.array(z.number().int()),
    lr: z.array(num),
    trainLoss: z.array(num),
    valLoss: z.array(num),
    valDice: z.array(pct),
    valIoU: z.array(pct),
    sec: z.array(num),
  }),
});

const figure = z.object({
  id: z.string(),
  model: z.enum(MODEL_KEYS),
  kind: z.enum(["explain", "panel", "legend", "input", "deletion", "internal", "qualitative", "samples"]),
  src: z.string().startsWith("/figures/"),
  source: z.string(),
  sourceSha256: z.string().length(64),
  sha256: z.string().length(64),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  bytes: z.number().int().positive(),
  caseId: isicId.optional(),
  crop: z.array(z.number().int()).length(4).optional(),
});

const caseRefs = z.object({ panel: z.string(), legend: z.string(), explain: z.string() });

const xaiRow = z.object({
  id: isicId,
  explainedRegion: z.enum(["prediction", "GT"]),
  score: num,
  n_superpixels: num,
  lime_R2: num,
  lesion_area_ratio: num,
  spearman_LIME_SHAP: num,
  top5_jaccard_LIME_SHAP: num,
  dice: num,
  lesion_covered: num,
  outside_lesion: num,
  area_ratio: num,
  LIME_deletion_AUC: num,
  LIME_insertion_AUC: num,
  LIME_lesion_energy: num,
  SHAP_deletion_AUC: num,
  SHAP_insertion_AUC: num,
  SHAP_lesion_energy: num,
  Random_deletion_AUC: num,
  Random_insertion_AUC: num,
  Random_lesion_energy: num,
  LIME_seconds: num,
  SHAP_seconds: num,
});

const methodSummary = z.object({
  deletionAUC: num,
  insertionAUC: num,
  lesionEnergy: num,
  secondsPerImage: num.optional(),
});

const xaiSummary = z.object({
  methods: z.object({ LIME: methodSummary, SHAP: methodSummary, Random: methodSummary }),
  spearmanLimeShap: num,
  top5Jaccard: num,
  chanceLesionEnergy: num,
  dice: pct,
  lesionCovered: pct,
  outsideLesion: pct,
  areaRatio: num,
  n: z.number().int(),
  usedGtRegion: z.number().int(),
});

export const exhibitSchema = z.object({
  schemaVersion: z.literal("1.0.0"),
  dataset: z.string(),
  split: z.object({
    train: z.number().int(),
    val: z.number().int(),
    test: z.number().int(),
    seed: z.number().int(),
    identicalAcrossRuns: z.literal(true),
  }),
  runs: z.object({ vmunet: run, vit: run }),
  paperReference: z.object({ vmunetIsic18: z.object({ DSC: pct, mIoU: pct, Acc: pct, Spe: pct, Sen: pct }).nullable() }),
  paired: z.object({
    n: z.number().int(),
    meanVmunet: pct,
    meanVit: pct,
    meanDiff: num,
    ciLow: num,
    ciHigh: num,
    wilcoxonP: num,
    wilcoxonStatistic: num,
    vitBetter: z.number().int(),
    vmunetBetter: z.number().int(),
    ties: z.number().int(),
    nBoot: z.number().int(),
    direction: z.string(),
  }),
  globalGap: num,
  derived: z.object({ paramsFewerPct: num, flopsFewerPct: num }),
  perImage: z.array(z.object({ id: isicId, vmunet: pct, vit: pct })),
  examples: z.object({ favoursVmunet: isicId, favoursVit: isicId }),
  galleries: z.object({
    vmunet: z.object({ figure: z.string(), rows: z.array(z.object({ id: isicId, tag: z.enum(["best", "median", "worst"]), dice: pct })).length(9) }),
    vit: z.object({ figure: z.string(), rows: z.array(z.object({ id: isicId, tag: z.enum(["best", "median", "worst"]), dice: pct })).length(9) }),
  }),
  cases: z.array(z.object({ id: isicId, input: z.string(), vmunet: caseRefs, vit: caseRefs })),
  figures: z.array(figure),
  xai: z.object({
    ids: z.array(isicId),
    settings: z.object({ superpixels: z.number().int(), samples: z.number().int() }),
    rows: z.object({ vmunet: z.array(xaiRow), vit: z.array(xaiRow) }),
    summary: z.object({ vmunet: xaiSummary, vit: xaiSummary }),
    deletionFigure: z.string(),
  }),
  internalMaps: z.object({
    model: z.literal("vit"),
    figure: z.string(),
    ids: z.array(isicId),
    layers: z.array(z.object({ map: z.string(), layer: z.number().int(), n: z.number().int(), lesionFocusMean: num, top20InsideMean: num })),
  }),
  architecture: z.object({
    vmunet: z.object({
      patch: z.number().int(),
      dims: z.array(z.number().int()).length(4),
      depths: z.array(z.number().int()).length(4),
      depthsDecoder: z.array(z.number().int()).length(4),
      dState: z.number().int(),
      imgSize: z.number().int(),
    }),
    vit: z.object({
      patch: z.number().int(),
      hidden: z.number().int(),
      layers: z.number().int(),
      heads: z.number().int(),
      taps: z.array(z.number().int()).length(4),
      featureSize: z.number().int(),
      imgSize: z.number().int(),
    }),
  }),
  codeChecks: z.object({ iouIsForeground: z.boolean(), augmentation: z.string() }),
});

export type Exhibit = z.infer<typeof exhibitSchema>;
export type Run = Exhibit["runs"]["vmunet"];
export type Figure = Exhibit["figures"][number];
export type PerImage = Exhibit["perImage"][number];
export type XaiRow = z.infer<typeof xaiRow>;

export const manifestSchema = z.object({
  schemaVersion: z.literal("1.0.0"),
  generator: z.record(z.string(), z.string()),
  inputs: z.record(z.string(), z.object({ file: z.string(), bytes: z.number(), sha256: z.string() })),
  archiveMembersUsed: z.record(z.string(), z.record(z.string(), z.string())),
  archiveMembersExcluded: z.record(z.string(), z.record(z.string(), z.string())),
  checkpoints: z.object({
    found: z.array(z.object({ model: z.string(), kind: z.string(), file: z.string(), bytes: z.number(), sha256: z.string() }).passthrough()),
    used: z.boolean(),
    note: z.string(),
  }),
  provenance: z.array(z.object({ quantity: z.string(), source: z.string(), calculation: z.string() })),
  figures: z.array(z.object({ id: z.string(), source: z.string(), sha256: z.string() }).passthrough()),
  imageLicense: z.object({ dataset: z.string(), license: z.string(), attribution: z.array(z.string()) }),
});
export type Manifest = z.infer<typeof manifestSchema>;
