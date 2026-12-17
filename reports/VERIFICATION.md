# Verification report

Date: 2026-12-17. Machine: Windows 11, Node 22.23.2, npm 11.16.0, Python 3.15.2 (venv: numpy 2.5.5, scipy 1.18.1, pillow 13.0.0), Next.js 16.5.2, Microsoft Edge (Playwright channel `msedge`).

## Passed

| Check | Result | Evidence |
|---|---|---|
| ESLint (next core-web-vitals + typescript) | 0 problems | `reports/verify-log.txt` |
| TypeScript `tsc --noEmit` (strict, noUncheckedIndexedAccess) | 0 errors | `reports/verify-log.txt` |
| Vitest data tests | 20 / 20 passed | split equality, duplicate/malformed ids, percent units, aggregation, best epoch, paired stats, run mixing, figure links, public-asset policy, CSV, diagram dimensions |
| Python importer tests | 20 / 20 passed (incl. 3 regression tests on the supplied archives) | `reports/verify-log.txt` |
| Production build | passed, `/` prerendered static | `reports/verify-log.txt` |
| Importer determinism | two runs give byte-identical JSON, CSV and WebP | sha256 comparison |
| Browser tests at 390, 768, 1440, 1366×768 | 32 / 32 passed (8 tests × 4 viewports) | `reports/browser-log.txt`, `reports/browser-results.json` |

Browser tests cover: no console errors or warnings, no failed (4xx/5xx) or external requests, no broken images, no horizontal overflow, both Dice scores and a real same-case figure above the fold (768/1440/1366), presentation mode (button, arrow keys, Next/Previous, progress, Escape, `?present=N` link), case deep link, linked zoom on both panels, table search/sort and a scores-only case, scatter selection opening the case explorer, axis toggles, CSV download, skip link and keyboard operation of the architecture lab, animation pausing off screen, reduced motion, print layout (nav and controls hidden, all seven chapters shown; A4 PDF saved locally). Keyboard-only tests ran in all four projects.

## Regression numbers (supplied archives)

All match the spec: global Dice 90.05 / 91.70, mIoU 81.90 / 84.68, accuracy 95.71 / 96.39, specificity 97.86 / 98.05, sensitivity 88.11 / 90.52, mean per-image Dice 89.54 / 90.73, wins 348 / 430, best/trained 63/113 and 199/249, params 27.43 / 87.69 M, reported FLOPs 13.54 / 52.84 G. Paired (ViT − VM-UNet, 778 ids): +1.19057 points, 95% bootstrap CI [+0.5406, +1.8695], Wilcoxon p = 0.000293, 0 ties. Global gap +1.65 (no CI attached). Derived: 69% fewer parameters, 74% fewer reported FLOPs.

## Data findings

See `reports/data_audit.md`. ViT best epoch 199 (lowest validation loss), early stop at 249; the VM-UNet archive still carries a comparison table from an earlier ViT run, recorded only in the audit. Both archives' paired-test JSONs disagree with the recomputed difference. All cross-model tables, paired files and comparison figures are excluded. mIoU is confirmed as foreground IoU (TP/(TP+FP+FN) in both notebooks; IoU = D/(2−D) holds).

## Not done / limits

- **Not deployed.** No Vercel deployment and no smoke test of a live URL; steps are in the README.
- **Checkpoints present but not used.** `mamba_best/last.pth` and `vit_best/last.pth` were hashed and their pickle globals listed without unpickling. No layer export: source ISIC images are absent, so predictions could not be regenerated or verified. No comparison wipe or mask toggles, because the archives only hold composite PNGs.
- **Image licence**: ISIC's data page lists 2018 Task 1 as CC-0 (inferred from page layout) and also gives CC-BY-NC attribution text for the aggregate 2018 training data. The page credits both. Confirm before publishing.
- Visual review was done from screenshots at all four sizes; no screen-reader or real-projector test was run.
- Training times come from history `sec` sums; hardware is not recorded in the exports. Inference speed, memory and HD95 are omitted.

## Update 2026-12-17: motion and plain-language pass

Added scroll-triggered reveals, a word-by-word headline, count-up scores, growing bars, charts that draw in, a reading-progress bar, a "project in three steps" strip and an "In short" summary per chapter. Motion follows the reduced-motion setting and print shows everything. Re-run after the change: lint, typecheck, Vitest 20/20, production build, Playwright 32/32 at 390, 768, 1440 and 1366×768. No console errors in a manual scroll-through.

## Update 2026-12-17: dark mode, legend fix

The ViT legend strip came from a figure whose title was already clipped at the top in the original export, so both legend images were replaced with a plain colour key (green = dermatologist, red = model). Added a dark theme that follows the system setting, with a remembered toggle in the nav; print always uses the light palette. Re-run: lint, typecheck, Vitest 20/20, build, Playwright 36/36 (new dark-mode test at all four viewports).

## Update 2026-12-17: clearer epoch wording

Epochs now lead with the final model everywhere: "Final model epoch (early stop at)" rows, per-model notes ("Final model: epoch N … early stopping ended it at epoch M"), labelled final-model and early-stop markers on the training curves (now stacked full width so labels are legible). All values read from data. Re-run: lint, typecheck, Vitest 20/20, Python 20/20, build, Playwright 36/36.
