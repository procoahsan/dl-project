import { ArrowDown, ArrowRight, BarChart3 } from "lucide-react";
import { exhibit, figure } from "@/lib/data";
import { Img, ModelName, Term } from "@/components/ui";
import SyncViewer from "@/components/SyncViewer";
import { CountUp, GrowBar, Reveal, WordReveal } from "@/components/motion";
import type { ModelKey } from "@/lib/schema";
import { credits } from "@/config/credits";

export function headline() {
  const { vmunet, vit } = exhibit.runs;
  const better = vit.metrics.DSC > vmunet.metrics.DSC ? "ViT" : "VM-UNet";
  const smaller = vmunet.paramsM < vit.paramsM ? "VM-UNet" : "ViT";
  const fewer = Math.round(Math.abs(1 - Math.min(vmunet.paramsM, vit.paramsM) / Math.max(vmunet.paramsM, vit.paramsM)) * 100);
  return `${better} scored higher on overlap. ${smaller} used ${fewer}% fewer parameters.`;
}

const COLOR: Record<ModelKey, string> = { vmunet: "var(--color-mamba)", vit: "var(--color-vit)" };
const INK: Record<ModelKey, string> = { vmunet: "var(--color-mamba-ink)", vit: "var(--color-vit-ink)" };

function CompareRow({ label, hint, unit, values }: { label: string; hint: string; unit: "%" | "M"; values: Record<ModelKey, number> }) {
  const scale = unit === "%" ? 100 : Math.max(values.vmunet, values.vit);
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="text-sm font-semibold">{label}</p>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      <div className="mt-2 space-y-1.5">
        {(["vmunet", "vit"] as const).map((m) => (
          <div key={m} className="grid grid-cols-[4.6rem_1fr_4.6rem] items-center gap-2 text-sm">
            <ModelName m={m} short />
            <div className="h-3 overflow-hidden rounded-sm bg-faint">
              <GrowBar pct={(values[m] / scale) * 100} color={COLOR[m]} />
            </div>
            <span className="tnum text-right font-medium" style={{ color: INK[m] }}>
              {values[m].toFixed(unit === "%" ? 2 : 1)}
              {unit === "%" ? "%" : " M"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Finding() {
  const { vmunet, vit } = exhibit.runs;
  const c = exhibit.cases.find((k) => k.id === "ISIC_0014347") ?? exhibit.cases[0]!;
  const row = exhibit.perImage.find((r) => r.id === c.id)!;

  return (
    <section id="finding" data-chapter="finding" aria-labelledby="finding-title" className="relative overflow-hidden pb-16 pt-10 sm:pb-24 sm:pt-14">
      <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-x-0 top-0 h-[40rem]" />
      <div className="relative mx-auto max-w-6xl px-5 sm:px-8">
        <Reveal y={8}>
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-muted">Mamba vs ViT · Skin lesion segmentation on ISIC 2018</p>
          <p className="mt-5 max-w-3xl text-lg text-muted">Which model traces the lesion more accurately, and how much computation does it take?</p>
          {credits.authors.length ? (
            <p className="mt-3 text-sm text-muted">
              {credits.project ? `${credits.project} by ` : "By "}
              {credits.authors.map((a, i) => (
                <span key={a.name}>
                  {i > 0 ? (i === credits.authors.length - 1 ? " and " : ", ") : ""}
                  <span className="font-medium text-ink">{a.name}</span>
                  {a.regNo ? <span className="font-mono text-xs"> ({a.regNo})</span> : null}
                </span>
              ))}
            </p>
          ) : null}
        </Reveal>
        <WordReveal id="finding-title" text={headline()} className="mt-3 max-w-4xl text-[2rem] leading-[1.08] sm:text-5xl lg:text-[3.4rem]" />

        <div className="mt-8 grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
          <div className="lg:col-start-1 lg:row-start-1">
            <Reveal delay={0.3}>
              <dl className="grid grid-cols-2 gap-6 border-y border-rule py-5">
                {(["vmunet", "vit"] as const).map((m) => (
                  <div key={m}>
                    <dt>
                      <ModelName m={m} />
                    </dt>
                    <dd className="mt-1 font-serif text-5xl sm:text-6xl" style={{ color: INK[m] }}>
                      <CountUp value={exhibit.runs[m].metrics.DSC} />
                      <span className="text-2xl">%</span>
                    </dd>
                    <dd className="mt-1 text-sm text-muted">global Dice · {exhibit.runs[m].paramsM.toFixed(2)} M parameters</dd>
                  </div>
                ))}
              </dl>
              <div className="no-print mt-5 flex flex-wrap gap-3">
                <a href="#cases" className="group inline-flex min-h-11 items-center gap-2 rounded bg-ink px-5 font-medium text-canvas transition-colors hover:opacity-90">
                  <ArrowDown size={16} aria-hidden="true" className="transition-transform group-hover:translate-y-0.5" /> Explore a case
                </a>
                <a href="#results" className="inline-flex min-h-11 items-center gap-2 rounded border border-ink px-5 font-medium transition-colors hover:bg-ink hover:text-canvas">
                  <BarChart3 size={16} aria-hidden="true" /> See the evidence
                </a>
              </div>
            </Reveal>
          </div>

          <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <Reveal delay={0.4}>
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
            </Reveal>
          </div>

          <div className="lg:col-start-1 lg:row-start-2">
            <Reveal delay={0.5}>
              <div className="space-y-5 rounded-md border border-rule bg-paper p-5">
                <CompareRow label="Accuracy" hint="global Dice, bar = 0 to 100%" unit="%" values={{ vmunet: vmunet.metrics.DSC, vit: vit.metrics.DSC }} />
                <CompareRow label="Size" hint="parameters, millions" unit="M" values={{ vmunet: vmunet.paramsM, vit: vit.paramsM }} />
                <p className="text-sm text-muted">
                  Accuracy differs by {(vit.metrics.DSC - vmunet.metrics.DSC).toFixed(2)} points. Size differs by {(vit.paramsM / vmunet.paramsM).toFixed(1)}×. That trade-off is the
                  story of this page.
                </p>
              </div>
            </Reveal>
          </div>
        </div>

        <div className="mt-16">
          <Reveal>
            <h2 className="font-sans text-sm font-semibold uppercase tracking-[0.14em] text-muted">The project in three steps</h2>
          </Reveal>
          <ol className="mt-5 grid gap-4 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
            <Step n={1} title="Start with a photo of a skin spot" delay={0}>
              <Img f={figure(c.input)} alt={`Dermoscopy photo ${c.id}`} className="aspect-square w-full rounded-sm object-cover" />
              <p className="mt-3 text-sm text-muted">One of {exhibit.split.test} held-out test photos from the ISIC 2018 challenge.</p>
            </Step>
            <Arrow />
            <Step n={2} title="Each model draws an outline" delay={0.12}>
              <Img f={figure(c.vit.panel)} alt={`${c.id}: ViT outline in red, dermatologist outline in green`} className="aspect-square w-full rounded-sm object-cover" />
              <p className="mt-3 text-sm text-muted">
                <Term def="marking which pixels belong to the lesion">Segmentation</Term>. Red: the model. Green: a dermatologist.
              </p>
            </Step>
            <Arrow />
            <Step n={3} title="Score how well they overlap" delay={0.24}>
              <div className="grid aspect-square w-full place-items-center rounded-sm bg-faint">
                <div className="text-center">
                  <p className="font-serif text-6xl" style={{ color: INK.vit }}>
                    <CountUp value={row.vit} />
                    <span className="text-2xl">%</span>
                  </p>
                  <p className="mt-1 text-sm text-muted">ViT on this photo</p>
                  <p className="mt-3 text-sm font-medium" style={{ color: INK.vmunet }}>
                    VM-UNet: {row.vmunet.toFixed(2)}%
                  </p>
                </div>
              </div>
              <p className="mt-3 text-sm text-muted">
                <Term def="shared area counted twice, divided by both areas; 100% means identical outlines">Dice</Term>, repeated for all {exhibit.split.test} photos.
              </p>
            </Step>
          </ol>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <Reveal>
              <div className="h-full rounded-md border-l-4 p-4" style={{ borderColor: COLOR.vmunet, background: "var(--color-mamba-soft)" }}>
                <p className="font-semibold" style={{ color: INK.vmunet }}>● VM-UNet: the Mamba model</p>
                <p className="mt-1 text-sm">
                  Reads the image like a sentence, scanning rows and columns in four directions with a{" "}
                  <Term def="a sequence layer that keeps a running summary as it moves">state-space</Term> layer. {vmunet.paramsM.toFixed(1)} M parameters.
                </p>
              </div>
            </Reveal>
            <Reveal delay={0.1}>
              <div className="h-full rounded-md border-l-4 p-4" style={{ borderColor: COLOR.vit, background: "var(--color-vit-soft)" }}>
                <p className="font-semibold" style={{ color: INK.vit }}>■ ViT-B/16: the Transformer model</p>
                <p className="mt-1 text-sm">
                  Cuts the image into 16×16 patches and lets every patch compare itself with every other using{" "}
                  <Term def="a layer that weighs how relevant each patch is to each other patch">attention</Term>. {vit.paramsM.toFixed(1)} M parameters.
                </p>
              </div>
            </Reveal>
          </div>
        </div>

        <p className="mt-10 border-l-2 border-vit pl-3 text-sm font-semibold">
          Research demonstration only. No clinical use. Every image is a saved prediction from the training notebooks; there is no upload and no live inference.
        </p>
      </div>
    </section>
  );
}

function Step({ n, title, delay, children }: { n: number; title: string; delay: number; children: React.ReactNode }) {
  return (
    <li className="list-none">
      <Reveal delay={delay} className="h-full">
        <div className="flex h-full flex-col rounded-md border border-rule bg-paper p-4 transition-shadow hover:shadow-[0_6px_24px_-12px_rgba(0,0,0,0.25)]">
          <span className="font-mono text-xs text-muted">Step {n}</span>
          <p className="mb-3 mt-1 font-semibold">{title}</p>
          {children}
        </div>
      </Reveal>
    </li>
  );
}

function Arrow() {
  return (
    <li aria-hidden="true" className="hidden list-none items-center justify-center text-muted md:flex">
      <ArrowRight size={22} />
    </li>
  );
}
