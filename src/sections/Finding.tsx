import { ArrowDown, BarChart3 } from "lucide-react";
import { exhibit, figure } from "@/lib/data";
import { ModelName, Term } from "@/components/ui";
import SyncViewer from "@/components/SyncViewer";

export function headline() {
  const { vmunet, vit } = exhibit.runs;
  const better = vit.metrics.DSC > vmunet.metrics.DSC ? "ViT" : "VM-UNet";
  const smaller = vmunet.paramsM < vit.paramsM ? "VM-UNet" : "ViT";
  const fewer = Math.round(Math.abs(1 - Math.min(vmunet.paramsM, vit.paramsM) / Math.max(vmunet.paramsM, vit.paramsM)) * 100);
  return `${better} scored higher on overlap. ${smaller} used ${fewer}% fewer parameters.`;
}

export default function Finding() {
  const { vmunet, vit } = exhibit.runs;
  const c = exhibit.cases.find((k) => k.id === "ISIC_0014347") ?? exhibit.cases[0]!;
  const dice = new Map(exhibit.perImage.map((r) => [r.id, r]));
  const row = dice.get(c.id)!;
  return (
    <section id="finding" data-chapter="finding" aria-labelledby="finding-title" className="pb-16 pt-10 sm:pb-24 sm:pt-16">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-muted">Mamba vs ViT · Skin lesion segmentation on ISIC 2018</p>
        <p className="mt-6 max-w-3xl text-lg text-muted">Which model traces the lesion more accurately, and how much computation does it take?</p>
        <h1 id="finding-title" className="mt-3 max-w-4xl text-[2rem] leading-[1.08] sm:text-5xl lg:text-[3.4rem]">
          {headline()}
        </h1>

        <div className="mt-8 grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
          <div className="lg:col-start-1 lg:row-start-1">
            <dl className="grid grid-cols-2 gap-6 border-y border-rule py-5">
              {(["vmunet", "vit"] as const).map((m) => (
                <div key={m}>
                  <dt>
                    <ModelName m={m} />
                  </dt>
                  <dd className="tnum mt-1 font-serif text-5xl sm:text-6xl" style={{ color: m === "vmunet" ? "var(--color-mamba-ink)" : "var(--color-vit-ink)" }}>
                    {exhibit.runs[m].metrics.DSC.toFixed(2)}
                    <span className="text-2xl">%</span>
                  </dd>
                  <dd className="mt-1 text-sm text-muted">
                    global Dice · {exhibit.runs[m].paramsM.toFixed(2)} M parameters
                  </dd>
                </div>
              ))}
            </dl>
            <div className="no-print mt-5 flex flex-wrap gap-3">
              <a href="#cases" className="inline-flex min-h-11 items-center gap-2 rounded bg-ink px-5 font-medium text-canvas hover:bg-black">
                <ArrowDown size={16} aria-hidden="true" /> Explore a case
              </a>
              <a href="#results" className="inline-flex min-h-11 items-center gap-2 rounded border border-ink px-5 font-medium hover:bg-ink hover:text-canvas">
                <BarChart3 size={16} aria-hidden="true" /> See the evidence
              </a>
            </div>
          </div>
          <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <p className="mb-3 text-sm text-muted">
              Same test image, both saved predictions: <span className="font-mono text-ink">{c.id}</span>. Green = dermatologist, red = model.
            </p>
            <SyncViewer
              caseId={c.id}
              compact
              panes={[
                { model: "vmunet", panel: figure(c.vmunet.panel), legend: figure(c.vmunet.legend), dice: row.vmunet },
                { model: "vit", panel: figure(c.vit.panel), legend: figure(c.vit.legend), dice: row.vit },
              ]}
            />
          </div>
          <div className="lg:col-start-1 lg:row-start-2">
            <p className="max-w-xl leading-relaxed">
              <Term def="drawing a boundary around the lesion, pixel by pixel">Segmentation</Term> is the task. The score is{" "}
              <Term def="twice the area where the model and the dermatologist agree, divided by both areas added together; 100% means identical outlines">Dice</Term>,
              pooled over all {exhibit.split.test} test images. <ModelName m="vmunet" /> is a{" "}
              <Term def="a network that mixes information by scanning the image as sequences with a selective state-space model">Mamba</Term>-based U-Net;{" "}
              <ModelName m="vit" /> uses a{" "}
              <Term def="a Vision Transformer that cuts the image into 16×16 patches and lets every patch attend to every other">ViT-B/16</Term> encoder.
            </p>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted">
              Global Dice gap {(vit.metrics.DSC - vmunet.metrics.DSC).toFixed(2)} points; parameters {vmunet.paramsM.toFixed(2)} M vs {vit.paramsM.toFixed(2)} M. Every
              image on this page is a saved prediction exported by the training notebooks. There is no login, no upload and no live or simulated inference.
            </p>

          </div>
        </div>
        <p className="mt-10 border-l-2 border-vit pl-3 text-sm font-semibold">Research demonstration only. No clinical use.</p>
      </div>
    </section>
  );
}
