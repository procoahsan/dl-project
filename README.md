# Mamba vs ViT — Skin lesion segmentation on ISIC 2018

A one-page research exhibit comparing **VM-UNet** (Mamba-based) and a **ViT-B/16 2D UNETR** on ISIC 2018 Task 1, built with Next.js (App Router), strict TypeScript, Tailwind CSS, Motion and Lucide icons. Everything shown comes from the two training runs' exported files; there is no live inference.

**Research demonstration only. No clinical use.**

## What is in the repo

| Path | Purpose |
|---|---|
| `src/app`, `src/sections`, `src/components` | The page: seven chapters, presentation mode, charts, case explorer, architecture lab |
| `src/data/exhibit.json` | Versioned public-safe data (schema 1.0.0), validated at build time by `src/lib/schema.ts` (zod) |
| `src/data/manifest.json` | Input hashes, archive members used and excluded, provenance of every number, image licence note |
| `public/figures/*.webp` | Optimised crops/copies of permitted figures from each run's own archive |
| `public/data/paired_dice.csv` | The 778 paired per-image Dice scores (download) |
| `importer/` | Offline Python importer (`import_data.py`), helpers (`lib.py`), pinned `requirements.txt`, unit tests |
| `tests/unit` | Vitest data checks (split, ids, units, aggregation, paired stats, run mixing, figure links) |
| `tests/browser` | Playwright checks at 390, 768, 1440 px and 1366×768 |
| `reports/` | `data_audit.md`, `VERIFICATION.md`, test logs (screenshots and print PDF are local only) |

The Vercel build needs only the committed outputs. No Python, GPU, network downloads, model hosting or Hugging Face services are used at build or run time.

## Setup

Requirements: Node.js 20.9+ (tested 22.23.2), npm 11. Python 3.15 only if you want to refresh the data.

```powershell
npm ci
```

```powershell
npm run dev
```

Open http://localhost:3000. Shareable links: `#results` (any chapter), `?case=ISIC_0014238#cases` (a case), `?present=3` (presentation mode at chapter 3; arrow keys move, Escape exits).

## Refreshing the data (optional, offline)

Put the inputs under `inputs/` (any sub-folder; names may carry suffixes such as ` (1)`): `vmunet_isic18_fair_results.zip`, `vit_isic18_results.zip`, `mamba-dl.ipynb`, `vit-2-0.ipynb`, `VMUnet.pdf`, `UNETR_Hatamizadeh_2022.pdf`. Optional weights `inputs/checkpoints/{mamba,vit}/{best,last}.pth` (or `mamba_best.pth` etc.) are only hashed; they are never unpickled. `inputs/` is git-ignored and excluded from Vercel uploads.

```powershell
python -m venv .venv
```

```powershell
.venv\Scripts\python -m pip install -r importer/requirements.txt
```

```powershell
npm run data:refresh
```

```powershell
npm run test:py
```

The importer reads ZIP members in place (no extraction), rejects unsafe member names, validates types, finite values, percent units, unique ids, identical splits, histories and best epochs, joins per-image scores by ISIC id, recomputes the paired Wilcoxon test and bootstrap CI, and writes `src/data/*.json`, `public/figures`, `public/data/paired_dice.csv` and `reports/data_audit.md`. Output is deterministic. Any validation failure stops with `DATA ERROR` and nothing is substituted.

Layer export from checkpoints is **not implemented**: the ISIC source images are not among the inputs, so predictions could not be regenerated or verified against the per-image CSV. The exhibit works from the archives alone.

## Checks

```powershell
npm run verify
```

runs lint, typecheck, Vitest and the production build. Browser checks (use the installed Microsoft Edge; set `PW_CHANNEL=chrome` for Chrome) run after a build:

```powershell
npm run build; npm run test:browser
```

## Deploying to Vercel

Not deployed yet. Before publishing, confirm you are comfortable redistributing the ISIC-derived figures (see `manifest.json` → `imageLicense`; ISIC lists Task 1 data as CC-0 and asks for attribution, which the page gives).

With the Vercel CLI (log in first with `npx vercel login`):

```powershell
npx vercel link
```

```powershell
npx vercel deploy
```

```powershell
npx vercel deploy --prod
```

Or import the Git repository in the Vercel dashboard: framework preset **Next.js**, install command `npm ci`, build command `npm run build`, output default, no environment variables. `.vercelignore` keeps `inputs/`, `.venv/`, caches and checkpoints out of uploads. After deploying, open the URL and check: the headline, `#results`, `?case=ISIC_0014238#cases`, `?present=1`, and `/data/paired_dice.csv`.

## Credits

Group members (shown in the opening and the footer) live in `src/config/credits.ts`: Muhammad Ahsan Nadeem (FA26-RAI-019) and Muhammad Arham Amir (FA26-RAI-020). Course and instructor can be added there too.

Papers: Ruan, Li, Xiang — *VM-UNet: Vision Mamba UNet for Medical Image Segmentation*; Hatamizadeh et al. — *UNETR: Transformers for 3D Medical Image Segmentation*, WACV 2022. Data: ISIC 2018 Challenge (Codella et al., arXiv:1902.03368; Tschandl et al., HAM10000, Sci. Data 2018).
