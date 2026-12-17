"""Offline importer for the "Mamba vs ViT" exhibit.

Reads the two results archives (and, for provenance and a few code facts, the notebooks and papers)
from an inputs folder, validates everything, recomputes the paired analysis, and writes:

  src/data/exhibit.json       versioned, public-safe data the site renders
  src/data/manifest.json      input hashes, archive members used/excluded, provenance of every number
  public/data/paired_dice.csv the 778 paired per-image Dice scores (download)
  public/figures/*.webp       optimised figure crops / copies, only from permitted members
  reports/data_audit.md       human-readable audit, including any conflicts found

Usage (from the repository root):
  python importer/import_data.py --inputs inputs

No notebook is executed, nothing is unpickled, no network access is needed.
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import platform
import re
import sys
import zipfile
from pathlib import Path

import numpy as np
import PIL
import scipy
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from importer.lib import (  # noqa: E402
    DataError, SafeZip, best_epoch_by_min_val_loss, check_split_equal, detect_image_panels, dice_iou_consistent,
    finite, paired_stats, parse_history, parse_per_image, parse_split, percent, pickle_globals, sha256_bytes,
    sha256_file,
)

SCHEMA_VERSION = "1.0.0"
ROOT = Path(__file__).resolve().parent.parent
SHOWCASE_IDS = ["ISIC_0013828", "ISIC_0014238", "ISIC_0014347"]
MODEL_KEYS = ("vmunet", "vit")
LABELS = {"vmunet": "VM-UNet", "vit": "ViT-B/16 2D UNETR"}
XAI_MODEL_NAME = {"vmunet": "VM-UNet", "vit": "ViT-B/16"}

# Archive members the site may use, per model. Everything else is listed as excluded with a reason.
USED = {
    "vmunet": ["config.json", "split.csv", "history.csv", "test_metrics.json", "test_per_image_dice.csv",
               "test_results.csv", "xai/xai_rows.csv", "xai/deletion_curves.png", "figures/qualitative_test.png",
               "figures/samples.png"] + [f"xai/explain_{i}.png" for i in SHOWCASE_IDS],
    "vit": ["config.json", "split.csv", "history.csv", "test_metrics.json", "test_per_image_dice.csv",
            "xai/xai_rows.csv", "xai/internal_maps_per_image.csv", "xai/internal_maps.png",
            "figures/qualitative_test.png"] + [f"xai/explain_{i}.png" for i in SHOWCASE_IDS],
}
EXCLUDE_REASON = {
    "paired_test.json": "cross-model comparison computed against an older counterpart run",
    "fair_paired_test.json": "cross-model comparison computed against an earlier ViT run, not the final one",
    "comparison_accuracy.csv": "cross-model summary table; embeds the earlier test-selected VM-UNet run",
    "fair_comparison_accuracy.csv": "cross-model summary table from an earlier ViT run, not the final one",
    "comparison_efficiency.csv": "cross-model summary table (timing columns unverified)",
    "fair_comparison_efficiency.csv": "cross-model summary table (embeds other run's history)",
    "comparison_speed.csv": "inference speed and memory not verifiable from these archives; omitted by policy",
    "figures/vit_vs_mamba_curves.png": "old comparative figure with embedded counterpart history",
    "figures/fair_vmunet_vs_vit_curves.png": "old comparative figure with embedded counterpart history",
    "figures/training_curves.png": "redrawn from history.csv instead",
    "xai/xai_summary.csv": "summary embeds the other model's older XAI rows; recomputed from own xai_rows.csv",
    "xai/xai_summary_vmunet.csv": "recomputed from own xai_rows.csv",
    "xai/xai_summary_vmunet_vs_vit.csv": "cross-model summary embedding the other model's older XAI rows",
    "xai/xai_paired_tests.csv": "cross-model tests against older counterpart XAI rows",
    "xai/region_coverage.csv": "cross-model table; recomputed from own xai_rows.csv",
    "xai/xai_vmunet_vs_vit.png": "old comparative figure embedding the other model's older XAI rows",
    "xai/internal_maps_summary.csv": "recomputed from internal_maps_per_image.csv",
    "xai/demo_ISIC_0014347.png": "byte-identical duplicate of xai/explain_ISIC_0014347.png",
}

INPUT_PATTERNS = {
    "vmunet_zip": "vmunet_isic18_fair_results*.zip",
    "vit_zip": "vit_isic18_results*.zip",
    "vmunet_notebook": "mamba-dl*.ipynb",
    "vit_notebook": "vit-2-0*.ipynb",
    "vmunet_paper": "VMUnet*.pdf",
    "vit_paper": "UNETR_Hatamizadeh_2022*.pdf",
}
SUFFIX_OK = re.compile(r"^(?:\s?\(\d+\))?$")


def find_input(inputs: Path, key: str) -> Path:
    pat = INPUT_PATTERNS[key]
    stem, ext = pat.split("*")
    hits = []
    for p in inputs.rglob(f"{stem}*{ext}"):
        rest = p.name[len(stem):-len(ext)] if ext else p.name[len(stem):]
        if SUFFIX_OK.match(rest) and "checkpoints" not in p.parts:
            hits.append(p)
    if len(hits) != 1:
        raise DataError(f"expected exactly one input matching {pat} under {inputs}, found {[str(h) for h in hits]}")
    return hits[0]


def find_checkpoints(inputs: Path) -> list[dict]:
    """Optional weights. Hash and list referenced globals only; never unpickle."""
    out = []
    cands = {}
    for model, alias in (("mamba", "mamba"), ("vit", "vit")):
        for kind in ("best", "last"):
            for p in [inputs / "checkpoints" / model / f"{kind}.pth", *inputs.rglob(f"{alias}_{kind}*.pth")]:
                if p.exists():
                    cands[(model, kind)] = p
                    break
    for (model, kind), p in sorted(cands.items()):
        info = {"model": "vmunet" if model == "mamba" else "vit", "kind": kind, "file": p.relative_to(inputs).as_posix(),
                "bytes": p.stat().st_size, "sha256": sha256_file(p)}
        try:
            with zipfile.ZipFile(p) as z:
                pk = [n for n in z.namelist() if n.endswith("data.pkl")]
                info["format"] = "torch zip"
                info["pickle_globals"] = pickle_globals(z.read(pk[0])) if pk else []
        except Exception as e:  # noqa: BLE001
            info["format"] = f"unreadable as torch zip ({type(e).__name__})"
        out.append(info)
    return out


def notebook_code(path: Path) -> str:
    nb = json.loads(path.read_text(encoding="utf-8"))
    return "\n".join("".join(c["source"]) for c in nb["cells"] if c["cell_type"] == "code")


def must(pattern: str, text: str, what: str, flags=0) -> re.Match:
    m = re.search(pattern, text, flags)
    if not m:
        raise DataError(f"notebook check failed: {what} (pattern {pattern!r} not found)")
    return m


def code_facts(mamba_code: str, vit_code: str) -> dict:
    """Facts read from notebook source text (not executed)."""
    f: dict = {}
    for name, code in (("vmunet", mamba_code), ("vit", vit_code)):
        must(r"mIoU=sd\(tp, tp \+ fp \+ fn\) \* 100", code, f"{name}: IoU formula")
        must(r"DSC=sd\(2 \* tp, 2 \* tp \+ fp \+ fn\)", code, f"{name}: Dice formula")
        must(r"TF\.hflip", code, f"{name}: horizontal flip")
        must(r"TF\.vflip", code, f"{name}: vertical flip")
        must(r"TF\.rotate\(img, ang\)", code, f"{name}: rotation")
        must(r"ang = random\.uniform\(0, 360\)", code, f"{name}: rotation range")
        must(r"bce = F\.binary_cross_entropy", code, f"{name}: BCE")
        must(r"\(x - x\.min\(\)\) / \(x\.max\(\) - x\.min\(\) \+ 1e-8\) \* 255\.0", code, f"{name}: min-max scaling")
        must(r"torch\.optim\.AdamW", code, f"{name}: AdamW")
        must(r"CosineAnnealingLR", code, f"{name}: cosine schedule")
    f["iou_is_foreground"] = True
    m = must(r"dims=\[(\d+), (\d+), (\d+), (\d+)\]", mamba_code, "VSSM dims")
    f["vmunet_dims"] = [int(x) for x in m.groups()]
    m = must(r"class VSSM\(nn\.Module\):\s+def __init__\(self, patch_size=(\d+)", mamba_code, "VSSM patch size")
    f["vmunet_patch"] = int(m.group(1))
    m = must(r"d_state=(\d+), d_conv=(\d+), expand=(\d+)", mamba_code, "SS2D d_state")
    f["vmunet_d_state"], f["vmunet_d_conv"], f["vmunet_expand"] = (int(x) for x in m.groups())
    must(r"layer_up\(x \+ skip_list\[-i\]\)", mamba_code, "additive skips")
    must(r"Final_PatchExpand2D\(dim=dims_decoder\[-1\], dim_scale=4", mamba_code, "final x4 expand")
    m = must(r"\(c\.hidden_size, c\.num_hidden_layers, c\.num_attention_heads, c\.patch_size\) == \((\d+), (\d+), (\d+), (\d+)\)",
             vit_code, "ViT-B/16 assertion")
    f["vit_hidden"], f["vit_layers"], f["vit_heads"], f["vit_patch"] = (int(x) for x in m.groups())
    m = must(r"if i in \((\d+), (\d+), (\d+)\): taps\.append", vit_code, "ViT taps")
    f["vit_taps"] = [int(x) for x in m.groups()] + [f["vit_layers"]]
    must(r"t\[:, 1:\]\.transpose", vit_code, "CLS removal")
    must(r"interpolate_pos_encoding=True", vit_code, "position interpolation")
    must(r"nn\.InstanceNorm2d", vit_code, "InstanceNorm")
    must(r"nn\.LeakyReLU\(0\.01", vit_code, "LeakyReLU")
    must(r"torch\.cat\(\[x, skip\], 1\)", vit_code, "concatenation skips")
    must(r"self\.skip0 = ResBlock\(3, f\)", vit_code, "raw-image branch")
    must(r"x = x / 127\.5 - 1\.0", vit_code, "ViT input scaling")
    must(r"return torch\.sigmoid\(self\.head\(y\)\)", vit_code, "ViT sigmoid head")
    must(r"return torch\.sigmoid\(logits\)", mamba_code, "VM-UNet sigmoid")
    # Reported FLOPs constants: each model's figure taken from its own notebook.
    m = must(r'"VM-UNet": \[n_params / 1e6, ([\d.]+),', mamba_code, "VM-UNet FLOPs constant")
    f["vmunet_flops_g"] = float(m.group(1))
    m = must(r'"ViT-B/16 U-Net": \[n_params / 1e6, ([\d.]+),', vit_code, "ViT FLOPs constant")
    f["vit_flops_g"] = float(m.group(1))
    m = must(r"#.*FLOPs at 256 px: ([^\n]+)", vit_code, "FLOPs method comment")
    f["flops_method_comment"] = m.group(1).strip()
    # Embedded counterpart constants (documented in the provenance note, never displayed as results).
    m = must(r"VIT_BEST_EPOCH, VIT_PARAMS_M, VIT_FLOPS_G = (\d+),", mamba_code, "embedded ViT epoch in Mamba notebook")
    f["mamba_notebook_embedded_vit_epoch"] = int(m.group(1))
    return f


def read_run(z: SafeZip, key: str) -> dict:
    cfg = z.json("config.json")
    tm = z.json("test_metrics.json")
    t = tm["test"]
    metrics = {k: percent(t[k], f"{key} test {k}") for k in ("DSC", "mIoU", "Acc", "Spe", "Sen")}
    metrics["loss"] = finite(t["loss"], f"{key} test loss")
    if not dice_iou_consistent(metrics["DSC"], metrics["mIoU"]):
        raise DataError(f"{key}: mIoU is not the foreground IoU implied by pooled Dice")
    split = parse_split(z.csv("split.csv"), f"{key} split.csv")
    hist = parse_history(z.csv("history.csv"), f"{key} history.csv")
    per = parse_per_image(z.csv("test_per_image_dice.csv"), f"{key} test_per_image_dice.csv", split["test"])
    best = int(tm["best_epoch"])
    if best != best_epoch_by_min_val_loss(hist):
        raise DataError(f"{key}: best_epoch {best} != argmin(val_loss) {best_epoch_by_min_val_loss(hist)}")
    if cfg.get("split_mode") != "strict" or tm.get("split_mode") != "strict":
        raise DataError(f"{key}: run is not strict-split")
    if key == "vit":
        params_m = finite(tm["params_M"], "vit params_M")
        params_src = "vit_isic18_results.zip:test_metrics.json params_M"
    else:
        rows = z.csv("test_results.csv")
        fair = [r for r in rows if r[""].startswith("VM-UNet fair run")]
        if len(fair) != 1 or f"epoch {best}" not in fair[0][""]:
            raise DataError("vmunet: cannot find own fair-run row in test_results.csv")
        params_m = finite(fair[0]["#Params(M)"], "vmunet params")
        for k in ("DSC", "mIoU", "Acc", "Spe", "Sen"):
            if abs(round(metrics[k], 2) - finite(fair[0][k], k)) > 1e-9:
                raise DataError(f"vmunet: test_results.csv {k} disagrees with test_metrics.json")
        paper = [r for r in rows if r[""].startswith("VM-UNet (paper")]
        params_src = "vmunet_isic18_fair_results.zip:test_results.csv row 'VM-UNet fair run' #Params(M)"
    xai = z.csv("xai/xai_rows.csv")
    run = dict(config=cfg, metrics=metrics, split=split, history=hist, per_image=per, best_epoch=best,
               epochs_trained=len(hist["epoch"]), params_m=params_m, params_src=params_src, xai_rows=xai)
    if key == "vmunet":
        run["paper_row"] = {k: finite(paper[0][k], k) for k in ("DSC", "mIoU", "Acc", "Spe", "Sen")} if paper else None
    return run


XAI_FIELDS = ["score", "n_superpixels", "lime_R2", "lesion_area_ratio", "spearman_LIME_SHAP", "top5_jaccard_LIME_SHAP",
              "dice", "lesion_covered", "outside_lesion", "area_ratio",
              "LIME_deletion_AUC", "LIME_insertion_AUC", "LIME_lesion_energy",
              "SHAP_deletion_AUC", "SHAP_insertion_AUC", "SHAP_lesion_energy",
              "Random_deletion_AUC", "Random_insertion_AUC", "Random_lesion_energy", "LIME_seconds", "SHAP_seconds"]


def read_xai(rows: list[dict], key: str, per_image: dict[str, float]) -> list[dict]:
    out = []
    ids = [r["id"] for r in rows]
    if len(set(ids)) != len(ids):
        raise DataError(f"{key}: duplicate ids in xai_rows.csv")
    for r in rows:
        if r["model"] != XAI_MODEL_NAME[key]:
            raise DataError(f"{key}: xai_rows.csv contains another model's row ({r['model']}) -> run mixing")
        if r["id"] not in per_image:
            raise DataError(f"{key}: xai id {r['id']} is not a test image")
        row = {"id": r["id"], "explainedRegion": r["explained_region"]}
        for c in XAI_FIELDS:
            row[c] = finite(r[c], f"{key} xai {r['id']} {c}")
        # xai 'dice' is a fraction from region_coverage(); must equal this run's own per-image Dice.
        if abs(row["dice"] * 100 - per_image[r["id"]]) > 0.01:
            raise DataError(f"{key}: xai Dice for {r['id']} ({row['dice'] * 100:.3f}) != per-image CSV "
                            f"({per_image[r['id']]:.3f}) -> rows come from a different checkpoint")
        out.append(row)
    return out


def xai_summary(rows: list[dict]) -> dict:
    mean = lambda c: float(np.mean([r[c] for r in rows]))  # noqa: E731
    s = {m: {"deletionAUC": mean(f"{m}_deletion_AUC"), "insertionAUC": mean(f"{m}_insertion_AUC"),
             "lesionEnergy": mean(f"{m}_lesion_energy")} for m in ("LIME", "SHAP", "Random")}
    s["LIME"]["secondsPerImage"] = mean("LIME_seconds")
    s["SHAP"]["secondsPerImage"] = mean("SHAP_seconds")
    return {"methods": s, "spearmanLimeShap": mean("spearman_LIME_SHAP"), "top5Jaccard": mean("top5_jaccard_LIME_SHAP"),
            "chanceLesionEnergy": mean("lesion_area_ratio"), "dice": mean("dice") * 100,
            "lesionCovered": mean("lesion_covered") * 100, "outsideLesion": mean("outside_lesion") * 100,
            "areaRatio": mean("area_ratio"), "n": len(rows),
            "usedGtRegion": sum(r["explainedRegion"] == "GT" for r in rows)}


def save_webp(img: Image.Image, dest: Path, quality: int = 88) -> dict:
    dest.parent.mkdir(parents=True, exist_ok=True)
    buf = io.BytesIO()
    img.save(buf, "WEBP", quality=quality, method=6)
    data = buf.getvalue()
    dest.write_bytes(data)
    return {"width": img.width, "height": img.height, "bytes": len(data), "sha256": sha256_bytes(data)}


def build_figures(zips: dict[str, SafeZip], out_dir: Path) -> tuple[list[dict], list[dict]]:
    """Returns (figures, cases). Crops only the model's own GT-vs-prediction panel from its own archive."""
    figs, cases = [], []
    for old in out_dir.glob("*.webp"):
        old.unlink()

    def load(key, member):
        b = zips[key].read(member)
        return Image.open(io.BytesIO(b)).convert("RGB"), sha256_bytes(b)

    case_map = {i: {"id": i} for i in SHOWCASE_IDS}
    for key in MODEL_KEYS:
        panel_index = 1 if key == "vmunet" else 0   # VM-UNet: [image, GT vs pred, ...]; ViT: [GT vs pred, LIME, SHAP]
        expect_panels = 6 if key == "vmunet" else 3
        for cid in SHOWCASE_IDS:
            member = f"xai/explain_{cid}.png"
            img, src_hash = load(key, member)
            boxes = detect_image_panels(np.asarray(img))
            if len(boxes) != expect_panels:
                raise DataError(f"{key} {member}: expected {expect_panels} panels, found {len(boxes)}")
            b = boxes[panel_index]
            if abs(b.w - b.h) > 2:
                raise DataError(f"{key} {member}: panel not square ({b.w}x{b.h})")
            title_h = b.y0
            base = f"{key}-{cid}"
            full = save_webp(img, out_dir / f"{base}-explain.webp")
            panel = save_webp(img.crop((b.x0, b.y0, b.x1, b.y1)), out_dir / f"{base}-panel.webp", quality=92)
            title = save_webp(img.crop((b.x0, 0, b.x1, title_h)), out_dir / f"{base}-legend.webp", quality=92)
            common = {"model": key, "caseId": cid, "source": f"{zips[key].path.name}:{member}", "sourceSha256": src_hash}
            figs += [
                {**common, "id": f"{base}-explain", "kind": "explain", "src": f"/figures/{base}-explain.webp", **full},
                {**common, "id": f"{base}-panel", "kind": "panel", "src": f"/figures/{base}-panel.webp",
                 "crop": [b.x0, b.y0, b.x1, b.y1], **panel},
                {**common, "id": f"{base}-legend", "kind": "legend", "src": f"/figures/{base}-legend.webp",
                 "crop": [b.x0, 0, b.x1, title_h], **title},
            ]
            case_map[cid][key] = {"panel": f"{base}-panel", "legend": f"{base}-legend", "explain": f"{base}-explain"}
            if key == "vmunet":  # panel 0 of the VM-UNet figure is the plain input image (title = ISIC id)
                b0 = boxes[0]
                inp = save_webp(img.crop((b0.x0, b0.y0, b0.x1, b0.y1)), out_dir / f"input-{cid}.webp", quality=90)
                figs.append({**common, "id": f"input-{cid}", "kind": "input", "src": f"/figures/input-{cid}.webp",
                             "crop": [b0.x0, b0.y0, b0.x1, b0.y1], **inp})
                case_map[cid]["input"] = f"input-{cid}"
    cases = [case_map[i] for i in SHOWCASE_IDS]

    singles = [("vmunet", "xai/deletion_curves.png", "vmunet-deletion-curves", "deletion"),
               ("vit", "xai/internal_maps.png", "vit-internal-maps", "internal"),
               ("vmunet", "figures/qualitative_test.png", "vmunet-qualitative", "qualitative"),
               ("vit", "figures/qualitative_test.png", "vit-qualitative", "qualitative"),
               ("vmunet", "figures/samples.png", "augmentation-samples", "samples")]
    for key, member, fid, kind in singles:
        img, src_hash = load(key, member)
        meta = save_webp(img, out_dir / f"{fid}.webp")
        figs.append({"id": fid, "model": key, "kind": kind, "src": f"/figures/{fid}.webp",
                     "source": f"{zips[key].path.name}:{member}", "sourceSha256": src_hash, **meta})
    return figs, cases


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--inputs", default="inputs", help="folder holding the archives (searched recursively)")
    ap.add_argument("--out", default=str(ROOT), help="repository root to write into")
    args = ap.parse_args(argv)
    inputs, out = Path(args.inputs).resolve(), Path(args.out).resolve()

    paths = {k: find_input(inputs, k) for k in INPUT_PATTERNS}
    zips = {"vmunet": SafeZip(paths["vmunet_zip"]), "vit": SafeZip(paths["vit_zip"])}
    runs = {k: read_run(zips[k], k) for k in MODEL_KEYS}
    check_split_equal(runs["vmunet"]["split"], runs["vit"]["split"])
    split = runs["vit"]["split"]
    for k in MODEL_KEYS:
        if runs[k]["config"]["seed"] != 42:
            raise DataError(f"{k}: seed is not 42")

    mamba_code = notebook_code(paths["vmunet_notebook"])
    vit_code = notebook_code(paths["vit_notebook"])
    facts = code_facts(mamba_code, vit_code)

    test_ids = split["test"]
    st = paired_stats(test_ids, runs["vmunet"]["per_image"], runs["vit"]["per_image"])

    xai = {k: read_xai(runs[k]["xai_rows"], k, runs[k]["per_image"]) for k in MODEL_KEYS}
    if [r["id"] for r in xai["vmunet"]] != [r["id"] for r in xai["vit"]]:
        raise DataError("XAI rows cover different ids or order between models")

    # ViT internal maps (own run only)
    im_rows = zips["vit"].csv("xai/internal_maps_per_image.csv")
    im: dict[str, list] = {}
    for r in im_rows:
        if not r["map"].startswith("ViT attention L"):
            raise DataError(f"vit internal maps: unexpected map {r['map']}")
        im.setdefault(r["map"], []).append((r["id"], finite(r["lesion_focus"], "lesion_focus"),
                                            finite(r["top20_inside_lesion"], "top20")))
    internal = [{"map": m, "layer": int(m.rsplit("L", 1)[1]), "n": len(v),
                 "lesionFocusMean": float(np.mean([x[1] for x in v])),
                 "top20InsideMean": float(np.mean([x[2] for x in v]))} for m, v in im.items()]
    im_ids = sorted({x[0] for v in im.values() for x in v})
    if im_ids != sorted(r["id"] for r in xai["vit"]):
        raise DataError("internal map ids differ from the XAI ids")

    fig_dir = out / "public" / "figures"
    figures, cases = build_figures(zips, fig_dir)

    # Examples favouring each model (largest gap in each direction) from the joined table.
    diffs = sorted(((runs["vit"]["per_image"][i] - runs["vmunet"]["per_image"][i], i) for i in test_ids))
    examples = {"favoursVmunet": diffs[0][1], "favoursVit": diffs[-1][1]}

    # Each run's qualitative_test.png rows, re-derived with the notebook's own rule (argsort of the
    # per-image Dice in file order: 3 best, 3 median, 3 worst). Galleries stay per model.
    galleries = {}
    for k in MODEL_KEYS:
        rows = zips[k].csv("test_per_image_dice.csv")
        d = np.array([float(r["dice"]) for r in rows])
        o = np.argsort(d)
        pick = list(o[-3:][::-1]) + list(o[len(o) // 2 - 1: len(o) // 2 + 2]) + list(o[:3])
        galleries[k] = [{"id": rows[j]["id"], "tag": t, "dice": float(d[j])}
                        for j, t in zip(pick, ["best"] * 3 + ["median"] * 3 + ["worst"] * 3)]

    hours = {k: float(np.sum(runs[k]["history"]["sec"]) / 3600) for k in MODEL_KEYS}
    sec_mean = {k: float(np.mean(runs[k]["history"]["sec"][1:])) for k in MODEL_KEYS}

    g = {k: runs[k]["metrics"]["DSC"] for k in MODEL_KEYS}
    params = {k: runs[k]["params_m"] for k in MODEL_KEYS}
    flops = {"vmunet": facts["vmunet_flops_g"], "vit": facts["vit_flops_g"]}

    def run_block(k):
        r, c = runs[k], runs[k]["config"]
        h = r["history"]
        return {
            "key": k, "label": LABELS[k], "runName": c["run_name"], "seed": c["seed"], "splitMode": c["split_mode"],
            "imgSize": c["img_size"], "batchSize": c["batch_size"], "lr": c["lr"], "etaMin": c["eta_min"],
            "tMax": c["t_max"], "weightDecay": c["weight_decay"], "betas": c["betas"], "threshold": c["threshold"],
            "patience": c["patience"], "minEpochs": c["min_epochs"], "maxEpochs": c["epochs"], "useAmp": c["use_amp"],
            "pretrained": ("VMamba-S, ImageNet-1k" if k == "vmunet" else f"{c['checkpoint']} (ImageNet-21k)"),
            "metrics": r["metrics"], "bestEpoch": r["best_epoch"], "epochsTrained": r["epochs_trained"],
            "paramsM": r["params_m"], "flopsG": flops[k], "trainHours": hours[k], "secPerEpochMean": sec_mean[k],
            "history": {"epoch": [int(e) for e in h["epoch"]], "lr": h["lr"], "trainLoss": h["train_loss"],
                        "valLoss": h["val_loss"], "valDice": h["DSC"], "valIoU": h["mIoU"], "sec": h["sec"]},
        }

    exhibit = {
        "schemaVersion": SCHEMA_VERSION,
        "dataset": "ISIC 2018 Task 1 (lesion boundary segmentation)",
        "split": {"train": len(split["train"]), "val": len(split["val"]), "test": len(split["test"]), "seed": 42,
                  "identicalAcrossRuns": True},
        "runs": {k: run_block(k) for k in MODEL_KEYS},
        "paperReference": {"vmunetIsic18": runs["vmunet"].get("paper_row")},
        "paired": {
            "n": st.n, "meanVmunet": st.mean_vmunet, "meanVit": st.mean_vit, "meanDiff": st.mean_diff,
            "ciLow": st.ci_low, "ciHigh": st.ci_high, "wilcoxonP": st.wilcoxon_p,
            "wilcoxonStatistic": st.wilcoxon_statistic, "vitBetter": st.vit_better,
            "vmunetBetter": st.vmunet_better, "ties": st.ties, "nBoot": st.n_boot,
            "direction": "ViT minus VM-UNet, Dice percentage points",
        },
        "globalGap": g["vit"] - g["vmunet"],
        "derived": {
            "paramsFewerPct": (1 - params["vmunet"] / params["vit"]) * 100,
            "flopsFewerPct": (1 - flops["vmunet"] / flops["vit"]) * 100,
        },
        "perImage": [{"id": i, "vmunet": runs["vmunet"]["per_image"][i], "vit": runs["vit"]["per_image"][i]}
                     for i in test_ids],
        "examples": examples,
        "galleries": {k: {"figure": f"{k}-qualitative", "rows": galleries[k]} for k in MODEL_KEYS},
        "cases": cases,
        "figures": figures,
        "xai": {
            "ids": [r["id"] for r in xai["vit"]],
            "settings": {"superpixels": runs["vmunet"]["config"].get("xai_superpixels"),
                         "samples": runs["vmunet"]["config"].get("xai_samples")},
            "rows": {k: xai[k] for k in MODEL_KEYS},
            "summary": {k: xai_summary(xai[k]) for k in MODEL_KEYS},
            "deletionFigure": "vmunet-deletion-curves",
        },
        "internalMaps": {"model": "vit", "figure": "vit-internal-maps", "ids": im_ids, "layers": internal},
        "architecture": {
            "vmunet": {"patch": facts["vmunet_patch"], "dims": facts["vmunet_dims"],
                       "depths": runs["vmunet"]["config"]["depths"],
                       "depthsDecoder": runs["vmunet"]["config"]["depths_decoder"],
                       "dState": facts["vmunet_d_state"], "imgSize": runs["vmunet"]["config"]["img_size"]},
            "vit": {"patch": facts["vit_patch"], "hidden": facts["vit_hidden"], "layers": facts["vit_layers"],
                    "heads": facts["vit_heads"], "taps": facts["vit_taps"],
                    "featureSize": runs["vit"]["config"]["feature_size"], "imgSize": runs["vit"]["config"]["img_size"]},
        },
        "codeChecks": {"iouIsForeground": facts["iou_is_foreground"], "augmentation": "hflip p=0.5, vflip p=0.5, "
                       "rotation by uniform(0,360) degrees p=0.5, same transform on image and mask"},
    }

    # ---------------------------------------------------------------- outputs
    data_dir = out / "src" / "data"
    data_dir.mkdir(parents=True, exist_ok=True)
    (data_dir / "exhibit.json").write_text(json.dumps(exhibit, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")

    csv_path = out / "public" / "data" / "paired_dice.csv"
    csv_path.parent.mkdir(parents=True, exist_ok=True)
    with open(csv_path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["id", "dice_vmunet_pct", "dice_vit_pct", "vit_minus_vmunet_pts"])
        for i in test_ids:
            a, b = runs["vmunet"]["per_image"][i], runs["vit"]["per_image"][i]
            w.writerow([i, repr(a), repr(b), repr(b - a)])

    used = {k: {m: sha256_bytes(zips[k].read(m)) for m in USED[k]} for k in MODEL_KEYS}
    excluded = {k: {m: EXCLUDE_REASON.get(m) or EXCLUDE_REASON.get(m.rsplit("/", 1)[-1]) or "not needed by the exhibit"
                    for m in sorted(zips[k].members) if m not in USED[k]} for k in MODEL_KEYS}
    checkpoints = find_checkpoints(inputs)
    manifest = {
        "schemaVersion": SCHEMA_VERSION,
        "generator": {"script": "importer/import_data.py", "python": platform.python_version(),
                      "numpy": np.__version__, "scipy": scipy.__version__, "pillow": PIL.__version__},
        "inputs": {k: {"file": p.relative_to(inputs).as_posix(), "bytes": p.stat().st_size, "sha256": sha256_file(p)}
                   for k, p in paths.items()},
        "archiveMembersUsed": used,
        "archiveMembersExcluded": excluded,
        "checkpoints": {"found": checkpoints, "used": False,
                        "note": "Weights were hashed and their pickle globals listed without unpickling. They are not "
                                "used: source ISIC images are not among the inputs, so no layer export was run."},
        "provenance": [
            {"quantity": "Global Dice, mIoU, accuracy, specificity, sensitivity",
             "source": "<archive>:test_metrics.json test.*",
             "calculation": "Pooled confusion matrix over all test pixels at threshold 0.5 (metrics_from_counts in "
                            "both notebooks). mIoU = TP/(TP+FP+FN), i.e. foreground IoU; checked IoU = D/(2-D)."},
            {"quantity": "Final model epoch", "source": "<archive>:test_metrics.json best_epoch",
             "calculation": "Lowest validation loss; verified equal to the first argmin of history.csv val_loss."},
            {"quantity": "Early stop epoch", "source": "<archive>:history.csv", "calculation": "Number of rows (last epoch run before early stopping ended training)."},
            {"quantity": "Training duration", "source": "<archive>:history.csv sec",
             "calculation": "Sum of sec / 3600. Hardware: notebooks target 2 x T4 on Kaggle (multi_gpu true); "
                            "the exports do not record the device, so treat as approximate."},
            {"quantity": "Parameters (M)", "source": f"VM-UNet: {runs['vmunet']['params_src']}; ViT: {runs['vit']['params_src']}",
             "calculation": "sum(p.numel()) / 1e6 as printed by each notebook."},
            {"quantity": "Reported FLOPs (G) at 256 px",
             "source": f"VM-UNet: {paths['vmunet_notebook'].name} efficiency table constant {flops['vmunet']}; "
                       f"ViT: {paths['vit_notebook'].name} efficiency table constant {flops['vit']}",
             "calculation": f"Constants typed into the notebooks, not recomputed here. Notebook comment: "
                            f"'{facts['flops_method_comment']}'. Not a latency measure."},
            {"quantity": "Paired mean Dice difference, CI, p",
             "source": "both archives: test_per_image_dice.csv, joined by ISIC id",
             "calculation": "diff = ViT - VM-UNet for the 778 sorted test ids; scipy.stats.wilcoxon(diff) two-sided; "
                            "bootstrap: for k in 0..4999 numpy.random.default_rng(k).choice(diff, 778).mean(); "
                            "percentiles 2.5 / 97.5."},
            {"quantity": "Parameter and FLOP reductions",
             "source": "values above", "calculation": "1 - VM-UNet / ViT, in percent."},
            {"quantity": "XAI summaries", "source": "<archive>:xai/xai_rows.csv (own model rows only)",
             "calculation": "Means over the 20 rows; Dice in the rows verified equal to the per-image CSV."},
            {"quantity": "ViT internal-map summaries", "source": "vit archive xai/internal_maps_per_image.csv",
             "calculation": "Means per layer over the 20 ids."},
        ],
        "figures": [{k: f[k] for k in ("id", "source", "sourceSha256", "sha256", "width", "height") if k in f}
                    | ({"crop": f["crop"]} if "crop" in f else {}) for f in figures],
        "imageLicense": {
            "dataset": "ISIC 2018 Challenge, Task 1",
            "license": "Listed as CC-0 for Task 1 on https://challenge.isic-archive.com/data/ (checked 2026-12-17); "
                       "the same page asks that the aggregate 'ISIC 2018: Training' data be cited (CC-BY-NC wording). "
                       "The exhibit credits both and is non-commercial.",
            "attribution": [
                "Codella N. et al., Skin Lesion Analysis Toward Melanoma Detection 2018: A Challenge Hosted by the "
                "International Skin Imaging Collaboration (ISIC), arXiv:1902.03368",
                "Tschandl P., Rosendahl C., Kittler H., The HAM10000 dataset, Sci. Data 5, 180161 (2018), "
                "doi:10.1038/sdata.2018.161",
            ],
        },
    }
    (data_dir / "manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")

    # ---------------------------------------------------------------- audit report
    fair = zips["vmunet"].csv("fair_comparison_accuracy.csv")
    vit_row = [r for r in fair if r[""].startswith("ViT-B/16")]
    lines = ["# Data audit", "", f"Schema {SCHEMA_VERSION}. Generated by importer/import_data.py.", "",
             "## Checks passed", "",
             f"- Splits identical across archives: train {len(split['train'])}, val {len(split['val'])}, "
             f"test {len(split['test'])}, seed 42, strict.",
             "- No duplicate or malformed ISIC ids; per-image files cover exactly the test split.",
             "- All metric columns finite and in percent (0..100).",
             f"- Best epochs equal argmin(val_loss): VM-UNet {runs['vmunet']['best_epoch']}, "
             f"ViT {runs['vit']['best_epoch']}.",
             "- mIoU equals D/(2-D) for pooled Dice, consistent with foreground IoU TP/(TP+FP+FN) in both notebooks.",
             "- XAI rows: one model per archive, same 20 ids in both, Dice equal to each run's per-image CSV.",
             "", "## Conflicts flagged", ""]
    if vit_row:
        lines.append(f"- vmunet archive fair_comparison_accuracy.csv lists '{vit_row[0]['']}' with "
                     f"{vit_row[0]['epochs trained']} epochs; the ViT archive says best epoch "
                     f"{runs['vit']['best_epoch']} with {runs['vit']['epochs_trained']} epochs. Excluded.")
    lines.append(f"- mamba-dl notebook embeds ViT constants (best epoch {facts['mamba_notebook_embedded_vit_epoch']}). "
                 "Not used.")
    lines.append(f"- vmunet fair_paired_test.json (mean diff {json.loads(zips['vmunet'].text('fair_paired_test.json'))['mamba_minus_vit']:+.4f}) "
                 f"and vit paired_test.json (vit_minus_mamba {json.loads(zips['vit'].text('paired_test.json'))['vit_minus_mamba']:+.4f}) "
                 f"disagree with the recomputed paired difference {st.mean_diff:+.5f}. Both excluded.")
    lines += ["", "## Recomputed paired analysis", "",
              f"- n = {st.n}, mean diff (ViT - VM-UNet) = {st.mean_diff:+.5f} pts",
              f"- 95% percentile bootstrap CI = [{st.ci_low:+.4f}, {st.ci_high:+.4f}] ({st.n_boot} resamples)",
              f"- Wilcoxon two-sided p = {st.wilcoxon_p:.6f}; ViT better {st.vit_better}, VM-UNet better "
              f"{st.vmunet_better}, ties {st.ties}",
              f"- Global Dice gap = {g['vit'] - g['vmunet']:+.4f} pts (pooled pixels; no CI attached)", "",
              "## Checkpoints", ""]
    if checkpoints:
        for c in checkpoints:
            lines.append(f"- {c['file']} ({c['bytes'] / 1e6:.1f} MB) sha256 {c['sha256'][:16]}..., "
                         f"pickle globals: {', '.join(c.get('pickle_globals', [])) or 'n/a'}")
        lines.append("- Not loaded. Source images are absent, so no layer export was attempted.")
    else:
        lines.append("- None found.")
    rep = out / "reports" / "data_audit.md"
    rep.parent.mkdir(parents=True, exist_ok=True)
    rep.write_text("\n".join(lines) + "\n", encoding="utf-8")

    for z in zips.values():
        z.close()
    print(f"ok: diff {st.mean_diff:+.5f} CI [{st.ci_low:+.4f}, {st.ci_high:+.4f}] p {st.wilcoxon_p:.6f}; "
          f"{len(figures)} figures; {len(checkpoints)} checkpoints hashed")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except DataError as e:
        print(f"DATA ERROR: {e}", file=sys.stderr)
        sys.exit(2)
