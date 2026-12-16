import unittest
from pathlib import Path

import numpy as np

from importer.import_data import read_xai
from importer.lib import (
    DataError, best_epoch_by_min_val_loss, check_ids, check_split_equal, detect_image_panels, dice_iou_consistent,
    global_metrics_from_counts, paired_stats, parse_history, parse_per_image, parse_split, percent,
)

ROOT = Path(__file__).resolve().parents[2]


def split_rows():
    return [{"id": "ISIC_0000001", "split": "train"}, {"id": "ISIC_0000002", "split": "val"},
            {"id": "ISIC_0000003", "split": "test"}, {"id": "ISIC_0000004", "split": "test"}]


class SplitTests(unittest.TestCase):
    def test_equal_splits_pass(self):
        a = parse_split(split_rows(), "a")
        check_split_equal(a, parse_split(list(reversed(split_rows())), "b"))

    def test_different_splits_fail(self):
        rows = split_rows()
        rows[0] = {"id": "ISIC_0000001", "split": "test"}
        with self.assertRaises(DataError):
            check_split_equal(parse_split(split_rows(), "a"), parse_split(rows, "b"))

    def test_duplicate_ids_fail(self):
        with self.assertRaises(DataError):
            check_ids(["ISIC_0000001", "ISIC_0000001"], "x")

    def test_malformed_ids_fail(self):
        with self.assertRaises(DataError):
            check_ids(["ISIC_1"], "x")

    def test_missing_per_image_id_fails(self):
        with self.assertRaises(DataError):
            parse_per_image([{"id": "ISIC_0000003", "dice": "90"}], "x", ["ISIC_0000003", "ISIC_0000004"])

    def test_extra_per_image_id_fails(self):
        rows = [{"id": i, "dice": "90"} for i in ("ISIC_0000003", "ISIC_0000004", "ISIC_0000009")]
        with self.assertRaises(DataError):
            parse_per_image(rows, "x", ["ISIC_0000003", "ISIC_0000004"])


class UnitTests(unittest.TestCase):
    def test_percent_range(self):
        self.assertEqual(percent("91.7", "x"), 91.7)
        for bad in ("101", "-1", "nan", "inf", "abc"):
            with self.assertRaises(DataError):
                percent(bad, "x")

    def test_fraction_column_rejected(self):
        rows = [{"id": "ISIC_0000003", "dice": "0.91"}, {"id": "ISIC_0000004", "dice": "0.88"}]
        with self.assertRaises(DataError):
            parse_per_image(rows, "x", ["ISIC_0000003", "ISIC_0000004"])


class MetricTests(unittest.TestCase):
    def test_pooled_metrics(self):
        m = global_metrics_from_counts(tp=80, fp=10, fn=10, tn=900)
        self.assertAlmostEqual(m["DSC"], 160 / 180 * 100)
        self.assertAlmostEqual(m["mIoU"], 80 / 100 * 100)
        self.assertAlmostEqual(m["Sen"], 80 / 90 * 100)
        self.assertAlmostEqual(m["Spe"], 900 / 910 * 100)
        self.assertTrue(dice_iou_consistent(m["DSC"], m["mIoU"]))

    def test_pooled_differs_from_mean_of_images(self):
        # A large well-segmented image and a small badly segmented one: pooling weights pixels.
        big = global_metrics_from_counts(900, 50, 50, 9000)
        small = global_metrics_from_counts(1, 5, 5, 1000)
        pooled = global_metrics_from_counts(901, 55, 55, 10000)
        self.assertGreater(pooled["DSC"], (big["DSC"] + small["DSC"]) / 2)

    def test_history_and_best_epoch(self):
        cols = ["epoch", "lr", "train_loss", "val_loss", "mIoU", "DSC", "Acc", "Spe", "Sen", "sec"]
        vals = [0.5, 0.3, 0.3, 0.4]
        rows = [dict(zip(cols, map(str, [i + 1, 1e-3, 0.5, v, 80, 89, 95, 97, 88, 60]))) for i, v in enumerate(vals)]
        h = parse_history(rows, "h")
        self.assertEqual(best_epoch_by_min_val_loss(h), 2)  # first minimum
        rows[2]["epoch"] = "7"
        with self.assertRaises(DataError):
            parse_history(rows, "h")


class PairedTests(unittest.TestCase):
    def test_join_by_id_not_position(self):
        ids = [f"ISIC_{i:07d}" for i in range(30)]
        rng = np.random.default_rng(0)
        a = {i: float(v) for i, v in zip(ids, rng.uniform(70, 95, 30))}
        b = {i: a[i] + 1.0 for i in ids}
        b_shuffled = dict(reversed(list(b.items())))
        s = paired_stats(ids, a, b_shuffled, n_boot=50)
        self.assertAlmostEqual(s.mean_diff, 1.0)
        self.assertEqual((s.vit_better, s.vmunet_better, s.ties), (30, 0, 0))

    def test_mismatched_ids_fail(self):
        with self.assertRaises(DataError):
            paired_stats(["ISIC_0000001"], {"ISIC_0000001": 1.0}, {"ISIC_0000002": 2.0}, n_boot=5)


class RunMixingTests(unittest.TestCase):
    def _row(self, model, dice):
        r = {"id": "ISIC_0000003", "model": model, "explained_region": "prediction"}
        for c in ("score", "n_superpixels", "lime_R2", "lesion_area_ratio", "spearman_LIME_SHAP",
                  "top5_jaccard_LIME_SHAP", "lesion_covered", "outside_lesion", "area_ratio", "LIME_seconds",
                  "SHAP_seconds") + tuple(f"{m}_{k}" for m in ("LIME", "SHAP", "Random")
                                          for k in ("deletion_AUC", "insertion_AUC", "lesion_energy")):
            r[c] = "0.5"
        r["dice"] = str(dice)
        return r

    def test_other_model_row_rejected(self):
        with self.assertRaises(DataError):
            read_xai([self._row("ViT-B/16", 0.9)], "vmunet", {"ISIC_0000003": 90.0})

    def test_other_checkpoint_rejected(self):
        with self.assertRaises(DataError):
            read_xai([self._row("VM-UNet", 0.8)], "vmunet", {"ISIC_0000003": 90.0})

    def test_own_row_accepted(self):
        rows = read_xai([self._row("VM-UNet", 0.9)], "vmunet", {"ISIC_0000003": 90.0})
        self.assertEqual(rows[0]["id"], "ISIC_0000003")


class PanelTests(unittest.TestCase):
    def test_detects_square_panels_and_skips_colorbar(self):
        img = np.full((300, 700, 3), 255, np.uint8)
        img[40:240, 20:220] = 120   # panel 1
        img[40:240, 300:500] = 60   # panel 2
        img[60:220, 520:535] = 0    # colour bar
        boxes = detect_image_panels(img)
        self.assertEqual([(b.x0, b.y0, b.w, b.h) for b in boxes], [(20, 40, 200, 200), (300, 40, 200, 200)])


@unittest.skipUnless(list((ROOT / "inputs").rglob("vmunet_isic18_fair_results*.zip")), "supplied archives not present")
class RegressionTests(unittest.TestCase):
    """Regression checks against the supplied archives (spec table)."""

    @classmethod
    def setUpClass(cls):
        from importer.import_data import find_input, read_run
        from importer.lib import SafeZip
        inputs = ROOT / "inputs"
        cls.runs = {k: read_run(SafeZip(find_input(inputs, f"{k}_zip")), k) for k in ("vmunet", "vit")}

    def test_metrics(self):
        exp = {"vmunet": dict(DSC=90.05, mIoU=81.90, Acc=95.71, Spe=97.86, Sen=88.11),
               "vit": dict(DSC=91.70, mIoU=84.68, Acc=96.39, Spe=98.05, Sen=90.52)}
        for k, e in exp.items():
            for m, v in e.items():
                self.assertEqual(round(self.runs[k]["metrics"][m], 2), v, f"{k} {m}")

    def test_epochs_and_params(self):
        self.assertEqual((self.runs["vmunet"]["best_epoch"], self.runs["vmunet"]["epochs_trained"]), (63, 113))
        self.assertEqual((self.runs["vit"]["best_epoch"], self.runs["vit"]["epochs_trained"]), (199, 249))
        self.assertEqual(round(self.runs["vmunet"]["params_m"], 2), 27.43)
        self.assertEqual(round(self.runs["vit"]["params_m"], 2), 87.69)

    def test_paired(self):
        ids = self.runs["vit"]["split"]["test"]
        s = paired_stats(ids, self.runs["vmunet"]["per_image"], self.runs["vit"]["per_image"])
        self.assertEqual(s.n, 778)
        self.assertAlmostEqual(s.mean_diff, 1.19057, places=5)
        self.assertAlmostEqual(s.ci_low, 0.5406, places=4)
        self.assertAlmostEqual(s.ci_high, 1.8695, places=4)
        self.assertAlmostEqual(s.wilcoxon_p, 0.000293, places=6)
        self.assertEqual((s.vit_better, s.vmunet_better, s.ties), (430, 348, 0))
        self.assertEqual(round(s.mean_vmunet, 2), 89.54)
        self.assertEqual(round(s.mean_vit, 2), 90.73)


if __name__ == "__main__":
    unittest.main()
