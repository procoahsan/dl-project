import { exhibit, manifest } from "@/lib/data";
import { credits } from "@/config/credits";
import { ModelName, Section } from "@/components/ui";

export default function Conclusion() {
  const { vmunet: a, vit: b } = exhibit.runs;
  const p = exhibit.paired;
  const d = exhibit.derived;
  return (
    <Section id="conclusion" title="Accuracy versus cost, honestly bounded." inShort="If you want the best outline, ViT is slightly better. If you want a smaller, cheaper model, VM-UNet gets very close with far fewer parameters.">
      <div className="grid gap-12 lg:grid-cols-2">
        <div className="space-y-4 text-lg leading-relaxed">
          <p>
            <ModelName m="vit" /> traced lesions slightly better: global Dice {b.metrics.DSC.toFixed(2)}% vs {a.metrics.DSC.toFixed(2)}%, and +{p.meanDiff.toFixed(2)} points per
            image (95% CI +{p.ciLow.toFixed(2)} to +{p.ciHigh.toFixed(2)}).
          </p>
          <p>
            <ModelName m="vmunet" /> did it with {Math.round(d.paramsFewerPct)}% fewer parameters and roughly {Math.round(d.flopsFewerPct)}% fewer reported FLOPs.
          </p>
          <p className="text-base text-muted">
            Whether about one point of Dice is worth {(b.paramsM / a.paramsM).toFixed(1)}× the parameters and {(b.flopsG / a.flopsG).toFixed(1)}× the reported FLOPs depends on the use; this exhibit does not answer that, and it is not a clinical evaluation.
          </p>
        </div>
        <div>
          <h3 className="font-sans text-base font-semibold">Limitations</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted">
            <li>One split and one training run per model; no repeated seeds, so run-to-run variation is unknown.</li>
            <li>Unequal starting points: VMamba-S on ImageNet-1k vs ViT-B/16 on ImageNet-21k, different learning rates and different decoders.</li>
            <li>FLOPs are constants reported in the notebooks; training times are approximate and the hardware is not recorded in the exports.</li>
            <li>Explainability covers {exhibit.xai.ids.length} images; internal maps exist only for ViT.</li>
            <li>Only saved predictions are shown; checkpoints were found but not used, because source images are not among the inputs.</li>
          </ul>
        </div>
      </div>

      <div className="mt-12 grid gap-10 lg:grid-cols-2">
        <div>
          <h3 className="font-sans text-base font-semibold">Papers and data</h3>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed">
            <li>J. Ruan, J. Li, S. Xiang. VM-UNet: Vision Mamba UNet for Medical Image Segmentation. ACM Transactions on Multimedia Computing, Communications and Applications (supplied PDF).</li>
            <li>A. Hatamizadeh et al. UNETR: Transformers for 3D Medical Image Segmentation. WACV 2022.</li>
            {manifest.imageLicense.attribution.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
          <p className="mt-3 text-xs text-muted">Image licence note: {manifest.imageLicense.license}</p>
        </div>
        <div>
          <h3 className="font-sans text-base font-semibold">Methods note: how ViT was trained and where the numbers come from</h3>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            <strong className="text-ink">ViT final model: epoch {b.bestEpoch}</strong> (lowest validation loss). Training ran {b.epochsTrained - b.bestEpoch} more epochs without
            improvement, then early stopping ended it at epoch {b.epochsTrained}. <strong className="text-ink">VM-UNet final model: epoch {a.bestEpoch}</strong>; early stopping
            ended it at epoch {a.epochsTrained}. Every number on this page comes from each model&apos;s own
            config, split, training history, test metrics, per-image Dice and XAI rows; the paired analysis is recomputed from the per-image scores. Comparison tables saved inside the
            archives from earlier runs are not used.
          </p>
        </div>
      </div>

      <details className="mt-12 rounded border border-rule bg-paper p-4">
        <summary className="cursor-pointer font-medium">Source manifest: trace every number to a file and calculation</summary>
        <div className="mt-4 space-y-6 text-sm">
          <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left">
            <thead className="text-xs text-muted">
              <tr className="border-b border-rule">
                <th scope="col" className="py-1 font-medium">Quantity</th>
                <th scope="col" className="py-1 font-medium">Source</th>
                <th scope="col" className="py-1 font-medium">Calculation</th>
              </tr>
            </thead>
            <tbody>
              {manifest.provenance.map((r) => (
                <tr key={r.quantity} className="border-b border-faint align-top">
                  <td className="py-2 pr-3">{r.quantity}</td>
                  <td className="break-all py-2 pr-3 font-mono text-xs">{r.source}</td>
                  <td className="py-2 text-muted">{r.calculation}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <div>
            <h4 className="font-semibold">Inputs (SHA-256)</h4>
            <ul className="mt-2 space-y-1 font-mono text-xs">
              {Object.entries(manifest.inputs).map(([k, v]) => (
                <li key={k} className="break-all">
                  {v.file} · {(v.bytes / 1e6).toFixed(1)} MB · {v.sha256}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4 className="font-semibold">Archive members excluded</h4>
            <ul className="mt-2 space-y-1 text-xs">
              {Object.entries(manifest.archiveMembersExcluded).flatMap(([k, mem]) =>
                Object.entries(mem).map(([name, why]) => (
                  <li key={`${k}${name}`}>
                    <span className="font-mono">{k === "vmunet" ? "vmunet" : "vit"}:{name}</span> <span className="text-muted">— {why}</span>
                  </li>
                )),
              )}
            </ul>
          </div>
          <p className="text-xs text-muted">
            Generated by {manifest.generator.script} (Python {manifest.generator.python}, NumPy {manifest.generator.numpy}, SciPy {manifest.generator.scipy}). Full file:{" "}
            <code className="font-mono">src/data/manifest.json</code>. Checkpoints: {manifest.checkpoints.note}
          </p>
        </div>
      </details>

      <footer className="mt-12 border-t border-rule pt-6 text-sm text-muted">
        <p className="font-semibold text-ink">Research demonstration only. No clinical use.</p>
        {credits.authors.length ? (
          <div className="mt-4">
            <p className="font-mono text-xs uppercase tracking-[0.14em]">{credits.project ?? "Project"} · group members</p>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {credits.authors.map((a) => (
                <li key={a.name} className="rounded border border-rule bg-paper px-3 py-2">
                  <span className="font-medium text-ink">{a.name}</span>
                  {a.regNo ? <span className="ml-2 font-mono text-xs">{a.regNo}</span> : null}
                </li>
              ))}
            </ul>
            {credits.course || credits.instructor ? (
              <p className="mt-2">
                {credits.course}
                {credits.course && credits.instructor ? " · " : ""}
                {credits.instructor ? `Instructor: ${credits.instructor}` : ""}
              </p>
            ) : null}
          </div>
        ) : null}
        {credits.note ? <p className="mt-1">{credits.note}</p> : null}
        <p className="mt-2">Data schema {exhibit.schemaVersion}.</p>
      </footer>
    </Section>
  );
}
