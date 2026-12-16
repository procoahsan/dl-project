"""Pure helpers for the offline importer: safe ZIP reading, validation, statistics, figure panels.

Nothing in this module executes notebook code or unpickles anything.
"""
from __future__ import annotations

import csv
import hashlib
import io
import json
import math
import pickletools
import re
import zipfile
from dataclasses import dataclass
from pathlib import Path, PurePosixPath

import numpy as np
from scipy.stats import wilcoxon

MAX_MEMBER_BYTES = 50 * 1024 * 1024  # results archives hold small CSVs and figures only
ISIC_ID = re.compile(r"^ISIC_\d{7}$")


class DataError(ValueError):
    """Raised when an input fails validation. The importer never substitutes constants."""


# --------------------------------------------------------------------------- hashing / zip
def sha256_file(path: Path, chunk: int = 1 << 22) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while True:
            b = f.read(chunk)
            if not b:
                break
            h.update(b)
    return h.hexdigest()


def sha256_bytes(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


class SafeZip:
    """Read-only view of a ZIP that rejects unsafe member names and oversized members."""

    def __init__(self, path: Path):
        self.path = Path(path)
        self._zf = zipfile.ZipFile(self.path)
        self.members: dict[str, zipfile.ZipInfo] = {}
        for info in self._zf.infolist():
            name = info.filename
            p = PurePosixPath(name)
            if name.startswith(("/", "\\")) or ".." in p.parts or ":" in name or "\\" in name:
                raise DataError(f"{self.path.name}: unsafe member name {name!r}")
            if info.is_dir():
                continue
            if info.file_size > MAX_MEMBER_BYTES:
                raise DataError(f"{self.path.name}: member {name} too large ({info.file_size} bytes)")
            if name in self.members:
                raise DataError(f"{self.path.name}: duplicate member {name}")
            self.members[name] = info

    def read(self, name: str) -> bytes:
        if name not in self.members:
            raise DataError(f"{self.path.name}: required member {name} is missing")
        data = self._zf.read(self.members[name])
        if len(data) != self.members[name].file_size:
            raise DataError(f"{self.path.name}: size mismatch for {name}")
        return data

    def text(self, name: str) -> str:
        return self.read(name).decode("utf-8")

    def json(self, name: str):
        return json.loads(self.text(name), parse_constant=_reject_constant)

    def csv(self, name: str) -> list[dict[str, str]]:
        return list(csv.DictReader(io.StringIO(self.text(name))))

    def close(self):
        self._zf.close()


def _reject_constant(c):
    raise DataError(f"non-finite JSON constant {c}")


# --------------------------------------------------------------------------- validation
def finite(x, what: str) -> float:
    try:
        v = float(x)
    except (TypeError, ValueError) as e:
        raise DataError(f"{what}: not a number ({x!r})") from e
    if not math.isfinite(v):
        raise DataError(f"{what}: not finite ({x!r})")
    return v


def percent(x, what: str) -> float:
    """A score stored in percent: must lie in [0, 100] and not look like a 0-1 fraction overall."""
    v = finite(x, what)
    if not 0.0 <= v <= 100.0:
        raise DataError(f"{what}: {v} is outside 0..100 (percent expected)")
    return v


def check_percent_column(values: list[float], what: str) -> None:
    """Guard against a 0-1 fraction column being read as percent."""
    if values and max(values) <= 1.0:
        raise DataError(f"{what}: all values <= 1, looks like a fraction, percent expected")


def check_ids(ids: list[str], what: str) -> None:
    bad = [i for i in ids if not ISIC_ID.match(i)]
    if bad:
        raise DataError(f"{what}: malformed ISIC ids {bad[:3]}")
    if len(set(ids)) != len(ids):
        seen, dup = set(), []
        for i in ids:
            if i in seen:
                dup.append(i)
            seen.add(i)
        raise DataError(f"{what}: duplicate ids {dup[:3]}")


def parse_split(rows: list[dict[str, str]], what: str) -> dict[str, list[str]]:
    if not rows or set(rows[0].keys()) != {"id", "split"}:
        raise DataError(f"{what}: expected columns id,split")
    ids = [r["id"] for r in rows]
    check_ids(ids, what)
    out: dict[str, list[str]] = {"train": [], "val": [], "test": []}
    for r in rows:
        if r["split"] not in out:
            raise DataError(f"{what}: unknown split {r['split']!r}")
        out[r["split"]].append(r["id"])
    return {k: sorted(v) for k, v in out.items()}


def check_split_equal(a: dict[str, list[str]], b: dict[str, list[str]]) -> None:
    for k in ("train", "val", "test"):
        if a[k] != b[k]:
            diff = sorted(set(a[k]) ^ set(b[k]))
            raise DataError(f"split '{k}' differs between runs ({len(diff)} ids, e.g. {diff[:3]})")


def parse_per_image(rows: list[dict[str, str]], what: str, test_ids: list[str]) -> dict[str, float]:
    if not rows or set(rows[0].keys()) != {"id", "dice"}:
        raise DataError(f"{what}: expected columns id,dice")
    ids = [r["id"] for r in rows]
    check_ids(ids, what)
    if sorted(ids) != sorted(test_ids):
        missing = sorted(set(test_ids) - set(ids))
        extra = sorted(set(ids) - set(test_ids))
        raise DataError(f"{what}: ids do not match the test split (missing {missing[:3]}, extra {extra[:3]})")
    out = {r["id"]: percent(r["dice"], f"{what} {r['id']}") for r in rows}
    check_percent_column(list(out.values()), what)
    return out


HISTORY_COLS = ["epoch", "lr", "train_loss", "val_loss", "mIoU", "DSC", "Acc", "Spe", "Sen", "sec"]


def parse_history(rows: list[dict[str, str]], what: str) -> dict[str, list[float]]:
    if not rows or list(rows[0].keys()) != HISTORY_COLS:
        raise DataError(f"{what}: unexpected history columns {list(rows[0].keys()) if rows else []}")
    h: dict[str, list[float]] = {c: [] for c in HISTORY_COLS}
    for k, r in enumerate(rows, 1):
        for c in HISTORY_COLS:
            v = finite(r[c], f"{what} row {k} {c}")
            if c in ("mIoU", "DSC", "Acc", "Spe", "Sen"):
                v = percent(v, f"{what} row {k} {c}")
            h[c].append(v)
        if h["epoch"][-1] != k:
            raise DataError(f"{what}: epochs not consecutive at row {k}")
        if h["sec"][-1] <= 0 or h["lr"][-1] <= 0:
            raise DataError(f"{what}: non-positive sec/lr at epoch {k}")
    check_percent_column(h["DSC"], f"{what} DSC")
    return h


def best_epoch_by_min_val_loss(h: dict[str, list[float]]) -> int:
    vl = h["val_loss"]
    return int(np.argmin(vl)) + 1  # first minimum, as `<` comparison in the training loop


# --------------------------------------------------------------------------- statistics
@dataclass
class PairedStats:
    n: int
    mean_vmunet: float
    mean_vit: float
    mean_diff: float
    ci_low: float
    ci_high: float
    wilcoxon_p: float
    wilcoxon_statistic: float
    vit_better: int
    vmunet_better: int
    ties: int
    n_boot: int


def paired_stats(ids: list[str], vmunet: dict[str, float], vit: dict[str, float], n_boot: int = 5000) -> PairedStats:
    """ViT minus VM-UNet, joined by ISIC id (never by row position)."""
    if sorted(vmunet) != sorted(vit):
        raise DataError("per-image Dice files cover different ids")
    ids = sorted(ids)
    a = np.array([vmunet[i] for i in ids], dtype=np.float64)
    b = np.array([vit[i] for i in ids], dtype=np.float64)
    diff = b - a
    w = wilcoxon(diff, alternative="two-sided")
    boots = np.array([np.random.default_rng(k).choice(diff, len(diff)).mean() for k in range(n_boot)])
    lo, hi = np.percentile(boots, [2.5, 97.5])
    return PairedStats(
        n=len(ids), mean_vmunet=float(a.mean()), mean_vit=float(b.mean()), mean_diff=float(diff.mean()),
        ci_low=float(lo), ci_high=float(hi), wilcoxon_p=float(w.pvalue), wilcoxon_statistic=float(w.statistic),
        vit_better=int((diff > 0).sum()), vmunet_better=int((diff < 0).sum()), ties=int((diff == 0).sum()),
        n_boot=n_boot,
    )


def global_metrics_from_counts(tp: float, fp: float, fn: float, tn: float) -> dict[str, float]:
    """Same formulas as metrics_from_counts() in both notebooks. mIoU here is foreground IoU."""
    sd = lambda x, y: float(x) / float(y) if y else 0.0  # noqa: E731
    return dict(mIoU=sd(tp, tp + fp + fn) * 100, DSC=sd(2 * tp, 2 * tp + fp + fn) * 100,
                Acc=sd(tp + tn, tp + tn + fp + fn) * 100, Spe=sd(tn, tn + fp) * 100, Sen=sd(tp, tp + fn) * 100)


def dice_iou_consistent(dice: float, iou: float, tol: float = 1e-6) -> bool:
    """For pooled counts, IoU = D / (2 - D) with D as a fraction."""
    d = dice / 100.0
    return abs(iou / 100.0 - d / (2 - d)) < tol


# --------------------------------------------------------------------------- figures
@dataclass
class Box:
    x0: int
    y0: int
    x1: int  # exclusive
    y1: int  # exclusive

    @property
    def w(self) -> int:
        return self.x1 - self.x0

    @property
    def h(self) -> int:
        return self.y1 - self.y0


def _runs(mask: np.ndarray, min_len: int) -> list[tuple[int, int]]:
    out, start = [], None
    for i, v in enumerate(list(mask) + [False]):
        if v and start is None:
            start = i
        elif not v and start is not None:
            if i - start >= min_len:
                out.append((start, i))
            start = None
    return out


def detect_image_panels(rgb: np.ndarray, white: int = 250, min_size: int = 120) -> list[Box]:
    """Find the square image axes in a matplotlib figure saved with axis('off').

    A column belongs to a panel when most of its pixels in some long vertical run are non-white.
    Narrow runs (colour bars) are rejected by `min_size`.
    """
    nonwhite = (rgb[..., :3] < white).any(-1)
    h = nonwhite.shape[0]
    col_frac = nonwhite.sum(0) / h
    boxes = []
    for x0, x1 in _runs(col_frac > 0.5, min_size):
        rows = nonwhite[:, x0:x1].mean(1) > 0.5
        rr = _runs(rows, min_size)
        if not rr:
            continue
        y0, y1 = max(rr, key=lambda r: r[1] - r[0])
        boxes.append(Box(x0, y0, x1, y1))
    return boxes


def pickle_globals(pkl: bytes) -> list[str]:
    """List the module.name globals a pickle would import, WITHOUT unpickling it."""
    found: set[str] = set()
    strings: list[str] = []
    for op, arg, _ in pickletools.genops(pkl):
        if op.name in ("SHORT_BINUNICODE", "BINUNICODE", "UNICODE", "BINUNICODE8"):
            strings.append(arg)
        elif op.name == "GLOBAL":
            found.add(str(arg).replace(" ", "."))
        elif op.name == "STACK_GLOBAL" and len(strings) >= 2:
            found.add(f"{strings[-2]}.{strings[-1]}")
    return sorted(found)
