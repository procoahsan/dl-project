import { Download, Printer } from "lucide-react";
import { exhibit } from "@/lib/data";
import { pval } from "@/lib/format";
import { ModelName, Note, Section, SourceTag, Term } from "@/components/ui";
import MetricDotPlot from "@/components/MetricDotPlot";
import PairScatter from "@/components/PairScatter";
import PrintButton from "@/components/PrintButton";
import { GrowBar } from "@/components/motion";

function CostBars({ title, unit, a, b, note }: { title: string; unit: string; a: number; b: number; note: string }) {
  const max = Math.max(a, b);
  return (
    <figure>
      <figcaption className="mb-3 text-sm font-semibold">{title}</figcaption>
      {(
        [
          ["vmunet", a],
          ["vit", b],
        ] as const
      ).map(([m, v]) => (
        <div key={m} className="mb-3 grid grid-cols-[6.5rem_1fr] items-center gap-3 text-sm">
          <ModelName m={m} short />
          <div className="flex h-7 items-center border-l border-ink">
            <GrowBar pct={(v / max) * 78} color={m === "vmunet" ? "var(--color-mamba)" : "var(--color-vit)"} />
            <span className="tnum whitespace-nowrap pl-2 text-sm">
              {v.toFixed(2)} {unit}
            </span>
          </div>
        </div>
      ))}
      <p className="mt-1 text-xs text-muted">Bars start at zero. {note}</p>
    </figure>
  );
}

export default function Results() {
  const { vmunet: a, vit: b } = exhibit.runs;
  const p = exhibit.paired;
  const d = exhibit.derived;
  const rows = [
    { name: "Global Dice", vmunet: a.metrics.DSC, vit: b.metrics.DSC },
    { name: "Foreground IoU (mIoU)", vmunet: a.metrics.mIoU, vit: b.metrics.mIoU },
    { name: "Pixel accuracy", vmunet: a.metrics.Acc, vit: b.metrics.Acc },
    { name: "Specificity", vmunet: a.metrics.Spe, vit: b.metrics.Spe },
    { name: "Sensitivity", vmunet: a.metrics.Sen, vit: b.metrics.Sen },
    { name: "Mean per-image Dice", vmunet: p.meanVmunet, vit: p.meanVit },
  ];
  const table: [string, string, string, string][] = [
    ...rows.map((r) => [r.name, r.vmunet.toFixed(2), r.vit.toFixed(2), "%"] as [string, string, string, string]),
    ["Images with higher Dice", String(p.vmunetBetter), String(p.vitBetter), `of ${p.n}, ${p.ties} ties`],
    ["Final model epoch (early stop at)", `${a.bestEpoch} (${a.epochsTrained})`, `${b.bestEpoch} (${b.epochsTrained})`, "epoch"],
    ["Parameters", a.paramsM.toFixed(2), b.paramsM.toFixed(2), "million"],
    ["Reported FLOPs at 256 px", a.flopsG.toFixed(2), b.flopsG.toFixed(2), "billion, notebook constants"],
  ];
  const highlight = exhibit.cases.map((c) => c.id);

  return (
    <Section
      id="results"
      inShort="ViT wins on accuracy by about one point, and the test below shows that this small gap is real, not luck. VM-UNet wins on size and compute, using about a third of the parameters."
      title={
        <>
          ViT is ahead by {p.meanDiff.toFixed(1)} Dice points per image on average, winning {p.vitBetter} images to {p.vmunetBetter}.
        </>
      }
      lede="All scores are percentages on the 778 held-out test images. Rounding happens only on screen."
    >
      <div className="grid gap-12 lg:grid-cols-2">
        <MetricDotPlot rows={rows} />
        <div>
          <table className="tnum w-full text-sm">
            <caption className="mb-2 text-left text-sm font-semibold">Exact values</caption>
            <thead className="text-left text-xs">
              <tr className="border-b border-ink">
                <th scope="col" className="py-2 font-medium text-muted">Metric</th>
                <th scope="col" className="py-2 text-right font-medium"><ModelName m="vmunet" short /></th>
                <th scope="col" className="py-2 text-right font-medium"><ModelName m="vit" short /></th>
                <th scope="col" className="py-2 pl-3 font-medium text-muted">Unit</th>
              </tr>
            </thead>
            <tbody>
              {table.map(([k, x, y, u]) => (
                <tr key={k} className="border-b border-faint">
                  <th scope="row" className="py-1.5 text-left font-normal">{k}</th>
                  <td className="text-right">{x}</td>
                  <td className="text-right">{y}</td>
                  <td className="pl-3 text-xs text-muted">{u}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Note className="mt-3">
            <Term def="intersection over union: shared area divided by the combined area of both outlines">IoU</Term> here is computed for the lesion class only (TP / (TP + FP +
            FN) in both notebooks), so the exported “mIoU” field is a foreground IoU, not a mean over lesion and background. Sensitivity is the share of lesion pixels found;
            specificity is the share of healthy-skin pixels left out.
          </Note>
        </div>
      </div>

      <div className="mt-16 grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <PairScatter rows={exhibit.perImage} highlight={highlight} />
        <div>
          <h3 className="font-sans text-base font-semibold">Is the per-image gap real?</h3>
          <dl className="mt-4 space-y-5">
            <div>
              <dt className="text-sm text-muted">Mean difference, ViT − VM-UNet</dt>
              <dd className="tnum font-serif text-4xl">+{p.meanDiff.toFixed(2)} <span className="text-lg">Dice points</span></dd>
              <dd className="mt-1 text-sm">On a typical test image, ViT&apos;s outline overlaps the expert&apos;s about one point more.</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">95% bootstrap confidence interval</dt>
              <dd className="tnum font-serif text-2xl">
                [+{p.ciLow.toFixed(2)}, +{p.ciHigh.toFixed(2)}]
              </dd>
              <dd className="mt-1 text-sm">
                We resampled the {p.n} images with replacement {p.nBoot.toLocaleString()} times; 95% of the resampled averages fell in this range. It excludes zero.
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Wilcoxon signed-rank test, two-sided</dt>
              <dd className="tnum font-serif text-2xl">p ≈ {pval(p.wilcoxonP)}</dd>
              <dd className="mt-1 text-sm">
                If the two models were equally good image by image, a pattern this one-sided would turn up about {Math.round(p.wilcoxonP * 10000)} times in 10,000. {p.ties}{" "}
                ties.
              </dd>
            </div>
          </dl>
          <Note className="mt-6">
            <strong className="text-ink">Two kinds of average.</strong> Global Dice pools every pixel of every image, so big lesions weigh more; it gives a gap of{" "}
            {exhibit.globalGap >= 0 ? "+" : "−"}
            {Math.abs(exhibit.globalGap).toFixed(2)} points. Mean per-image Dice gives each image equal weight; that is what the interval and the test above describe. The interval
            does not apply to the global gap.
          </Note>
          <Note className="mt-3">
            These numbers describe these two training runs on one split. The models also differ in pre-training data, learning rate and decoder, so the gap cannot be credited
            to attention versus state-space scanning alone.
          </Note>
        </div>
      </div>

      <div className="mt-16">
        <h3 className="font-sans text-xl font-semibold">Cost, kept separate from accuracy</h3>
        <div className="mt-6 grid gap-10 md:grid-cols-2">
          <CostBars title="Parameters (learned numbers)" unit="M" a={a.paramsM} b={b.paramsM} note={`VM-UNet has ${Math.round(d.paramsFewerPct)}% fewer: about ${(a.paramsM / b.paramsM).toFixed(2)} of ViT's size.`} />
          <CostBars
            title="Reported FLOPs per 256×256 image"
            unit="G"
            a={a.flopsG}
            b={b.flopsG}
            note={`Roughly ${Math.round(d.flopsFewerPct)}% fewer for VM-UNet. Constants typed into the notebooks, not measured here.`}
          />
        </div>
        <Note className="mt-4">
          <Term def="floating-point operations: a count of arithmetic steps for one forward pass">FLOPs</Term> estimate work, not wall-clock time. Speed depends on kernels and
          hardware, so no latency is inferred from these bars. The training times in Protocol include
          validation and saving and come from different-length runs.
        </Note>
        <SourceTag>test_metrics.json, test_per_image_dice.csv and history.csv in each archive; FLOPs from each notebook&apos;s efficiency table. See the manifest in Conclusion.</SourceTag>
      </div>

      <div className="no-print mt-10 flex flex-wrap gap-3">
        <a href="/data/paired_dice.csv" download className="inline-flex min-h-11 items-center gap-2 rounded border border-ink px-4 text-sm font-medium hover:bg-ink hover:text-canvas">
          <Download size={16} aria-hidden="true" /> Paired Dice CSV ({p.n} rows)
        </a>
        <PrintButton>
          <Printer size={16} aria-hidden="true" /> Print summary
        </PrintButton>
      </div>
    </Section>
  );
}
