import { exhibit, figure } from "@/lib/data";
import { Img, ModelName, Note, Section, SourceTag, Term } from "@/components/ui";
import TrainingCurves from "@/components/TrainingCurves";

const sci = (v: number) => {
  const e = Math.floor(Math.log10(v));
  const m = v / 10 ** e;
  return Math.abs(m - 1) < 1e-9 ? `1e${e}` : `${+m.toFixed(3)}e${e}`;
};

export default function Protocol() {
  const { vmunet: a, vit: b } = exhibit.runs;
  const s = exhibit.split;
  const total = s.train + s.val + s.test;
  const parts = [
    { k: "train", n: s.train, cls: "bg-ink text-canvas", label: "train" },
    { k: "val", n: s.val, cls: "bg-muted text-canvas", label: "validation" },
    { k: "test", n: s.test, cls: "bg-faint text-ink", label: "test" },
  ];
  const shared: [string, string][] = [
    ["Data split", `${s.train.toLocaleString()} / ${s.val} / ${s.test}, seed ${s.seed}, identical file in both archives (strict: test never used for choices)`],
    ["Input size", `${a.imgSize}×${a.imgSize} RGB`],
    ["Augmentation", exhibit.codeChecks.augmentation],
    ["Loss", "BCE + Dice, equal weights"],
    ["Batch, optimiser", `batch ${a.batchSize}; AdamW, betas ${a.betas.join(", ")}, weight decay ${a.weightDecay}`],
    ["Schedule", `cosine annealing, T_max ${a.tMax}`],
    ["Model selection", `lowest validation loss; patience ${a.patience}, at least ${a.minEpochs} epochs, at most ${a.maxEpochs}`],
    ["Threshold", `${a.threshold} on the sigmoid output`],
    ["Precision", a.useAmp || b.useAmp ? "mixed" : "fp32 (no mixed precision)"],
  ];
  const diff: [string, string, string][] = [
    ["Pre-training", a.pretrained, b.pretrained],
    ["Learning rate", sci(a.lr), sci(b.lr)],
    ["Minimum learning rate", sci(a.etaMin), sci(b.etaMin)],
    ["Pre-processing", "per-image min-max to 0–255", "same, then x/127.5 − 1 inside the model"],
    ["Decoder", "VSS blocks, additive skips", "conv residual blocks, concatenated skips + raw image"],
    ["Parameters", `${a.paramsM.toFixed(2)} M`, `${b.paramsM.toFixed(2)} M`],
    ["Final model epoch (early stop at)", `${a.bestEpoch} (${a.epochsTrained})`, `${b.bestEpoch} (${b.epochsTrained})`],
    ["Training time (sum of sec)", `${a.trainHours.toFixed(2)} h (${a.secPerEpochMean.toFixed(1)} s/epoch)`, `${b.trainHours.toFixed(2)} h (${b.secPerEpochMean.toFixed(1)} s/epoch)`],
  ];
  return (
    <Section
      id="protocol"
      inShort="To make the comparison fair, both models trained on the same photos, were tested on the same 778 photos, and stopped the same way. The charts show how each one learned over time."
      title="Same data, same rules, different starting points."
      lede="Both runs used the same images, the same split and the same stopping rule. The table separates what was shared from what was not."
    >
      <figure>
        <figcaption className="mb-2 text-sm font-semibold">ISIC 2018 Task 1 images, split once with seed {s.seed}</figcaption>
        <div className="flex h-12 w-full overflow-hidden rounded" role="img" aria-label={`Train ${s.train}, validation ${s.val}, test ${s.test} images`}>
          {parts.map((p) => (
            <div key={p.k} className={`flex items-center justify-center px-1 text-xs sm:text-sm ${p.cls}`} style={{ width: `${(p.n / total) * 100}%` }}>
              <span className="tnum truncate">{p.n.toLocaleString()}</span>
            </div>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted">
          {parts.map((p) => (
            <span key={p.k} className="tnum">
              {p.label}: {p.n.toLocaleString()} ({((p.n / total) * 100).toFixed(1)}%)
            </span>
          ))}
        </div>
      </figure>

      <div className="mt-12 grid gap-10 lg:grid-cols-2">
        <div>
          <h3 className="font-sans text-base font-semibold">Shared</h3>
          <dl className="mt-3 divide-y divide-faint border-y border-rule text-sm">
            {shared.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[9rem_1fr] gap-3 py-2">
                <dt className="text-muted">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div>
          <h3 className="font-sans text-base font-semibold">Different</h3>
          <table className="tnum mt-3 w-full border-y border-rule text-sm">
            <thead className="text-left text-xs">
              <tr className="border-b border-rule">
                <th scope="col" className="py-2 font-medium text-muted">Setting</th>
                <th scope="col" className="py-2 font-medium"><ModelName m="vmunet" short /></th>
                <th scope="col" className="py-2 font-medium"><ModelName m="vit" short /></th>
              </tr>
            </thead>
            <tbody>
              {diff.map(([k, x, y]) => (
                <tr key={k} className="border-b border-faint align-top">
                  <th scope="row" className="py-2 pr-2 text-left font-normal text-muted">{k}</th>
                  <td className="py-2 pr-2">{x}</td>
                  <td className="py-2">{y}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Note className="mt-3">
            Times are sums of each history&apos;s <code className="font-mono text-xs">sec</code> column and include validation and checkpoint saving. The notebooks target Kaggle
            with two T4 GPUs, but the exports do not record the device, so treat them as approximate. Inference speed and memory are not shown: they are not verifiable from these
            archives.
          </Note>
        </div>
      </div>

      <h3 className="mt-16 font-sans text-xl font-semibold">Training curves</h3>
      <p className="mt-2 max-w-2xl text-muted">
        <Term def="the error the model is trained to reduce; lower is better">Loss</Term> on training and validation images, and validation Dice, read straight from each
        run&apos;s <code className="font-mono text-sm">history.csv</code>. Lines end where training stopped; nothing is extrapolated.
      </p>
      <div className="mt-6">
        <TrainingCurves
          h={{
            vmunet: { epoch: a.history.epoch, trainLoss: a.history.trainLoss, valLoss: a.history.valLoss, valDice: a.history.valDice, best: a.bestEpoch, label: "VM-UNet" },
            vit: { epoch: b.history.epoch, trainLoss: b.history.trainLoss, valLoss: b.history.valLoss, valDice: b.history.valDice, best: b.bestEpoch, label: "ViT" },
          }}
        />
      </div>
      <Note className="mt-6">
        Why the final model is not the Dice peak: the loss also rewards confident probabilities (BCE) and averages soft Dice per image, while validation Dice counts pooled
        pixels after the 0.5 threshold. A model can keep sharpening its outlines (Dice rises) while becoming over-confident on a few mistakes (loss rises). The rule fixed in
        advance was minimum validation loss, and both runs follow it. Neither run used the test set to choose an epoch.
      </Note>

      <figure className="mt-12 max-w-3xl">
        <Img f={figure("augmentation-samples")} alt="Four augmented training images with their masks below, flipped and rotated together." />
        <figcaption className="mt-2 text-sm text-muted">Training-time augmentation as saved by the notebook: image and mask are flipped or rotated together.</figcaption>
        <SourceTag>{figure("augmentation-samples").source} (byte-identical in both archives)</SourceTag>
      </figure>
    </Section>
  );
}
