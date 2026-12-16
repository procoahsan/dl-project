import { exhibit, figure } from "@/lib/data";
import { Img, ModelName, Note, Section, SourceTag, Term } from "@/components/ui";
import type { ModelKey } from "@/lib/schema";

const METHODS = ["LIME", "SHAP", "Random"] as const;

export default function Explainability() {
  const x = exhibit.xai;
  const s = x.summary;
  const ms: ModelKey[] = ["vmunet", "vit"];
  const del = figure(x.deletionFigure);
  const im = figure(exhibit.internalMaps.figure);
  const rowsBy = (m: ModelKey) => new Map(x.rows[m].map((r) => [r.id, r]));
  const rv = rowsBy("vmunet");
  const rt = rowsBy("vit");

  return (
    <Section
      id="explainability"
      inShort={`These heat maps show which parts of the photo each model relied on. Warm colours mean “this area mattered”. Both models put ${(Math.min(x.summary.vmunet.methods.SHAP.lesionEnergy, x.summary.vit.methods.SHAP.lesionEnergy) / x.summary.vit.chanceLesionEnergy).toFixed(1)}–${(Math.max(x.summary.vmunet.methods.SHAP.lesionEnergy, x.summary.vit.methods.SHAP.lesionEnergy) / x.summary.vit.chanceLesionEnergy).toFixed(1)}× more importance on the lesion than chance would, so they are looking at the right place.`}
      title="Which pixels did each model rely on?"
      lede={
        <>
          Two <Term def="methods that estimate how much each image region pushed a model's output up or down">attribution</Term> methods were run on the same{" "}
          {x.ids.length} test images for both models. Three of them have pictures; the numbers below cover all {x.ids.length}.
        </>
      }
    >
      <div className="grid gap-8 lg:grid-cols-3">
        <div className="text-sm leading-relaxed">
          <h3 className="font-sans text-base font-semibold">What is being explained</h3>
          <p className="mt-2">
            One number per image: the model&apos;s mean lesion probability inside the region it segmented on the untouched image (pixels at or above 0.5). If a model
            found fewer than 50 pixels, the expert&apos;s region is used instead; that happened on {s.vmunet.usedGtRegion} (VM-UNet) and {s.vit.usedGtRegion} (ViT) of the{" "}
            {x.ids.length} images.
          </p>
        </div>
        <div className="text-sm leading-relaxed">
          <h3 className="font-sans text-base font-semibold">How</h3>
          <p className="mt-2">
            The image is cut into about {x.settings.superpixels}{" "}
            <Term def="small patches of similar colour found by the SLIC algorithm">superpixels</Term>. Hiding a superpixel means filling it with its mean colour.{" "}
            <Term def="fits a simple linear model to how the score changes when random sets of superpixels are hidden">LIME</Term> and{" "}
            <Term def="Kernel SHAP: shares the score among superpixels using game-theory weights over many hidden/visible combinations">Kernel SHAP</Term> each use{" "}
            {x.settings.samples.toLocaleString()} perturbed copies.
          </p>
        </div>
        <div className="text-sm leading-relaxed">
          <h3 className="font-sans text-base font-semibold">Reading the maps</h3>
          <p className="mt-2">
            In the figures, red superpixels support the lesion score and blue ones lower it (blue–white–red scale, symmetric around zero). The green line is the
            expert&apos;s outline. Attribution shows what the score depended on; it is not a measure of segmentation quality, and it is not a causal account of the model.
          </p>
        </div>
      </div>

      <div className="mt-12 overflow-x-auto">
        <table className="tnum w-full min-w-[640px] text-sm">
          <caption className="mb-2 text-left text-sm font-semibold">Means over the same {x.ids.length} images, each model&apos;s own rows</caption>
          <thead className="text-left text-xs">
            <tr className="border-b border-ink">
              <th scope="col" className="py-2 font-medium text-muted">Model · method</th>
              <th scope="col" className="py-2 text-right font-medium">Deletion AUC ↓</th>
              <th scope="col" className="py-2 text-right font-medium">Insertion AUC ↑</th>
              <th scope="col" className="py-2 text-right font-medium">Lesion energy ↑</th>
              <th scope="col" className="py-2 text-right font-medium">Seconds / image</th>
            </tr>
          </thead>
          <tbody>
            {ms.flatMap((m) =>
              METHODS.map((k, i) => {
                const v = s[m].methods[k];
                return (
                  <tr key={`${m}-${k}`} className={`border-b ${i === 2 ? "border-rule" : "border-faint"}`}>
                    <th scope="row" className="py-1.5 text-left font-normal">
                      <ModelName m={m} short /> · {k === "Random" ? "Random baseline" : k}
                    </th>
                    <td className="text-right">{v.deletionAUC.toFixed(3)}</td>
                    <td className="text-right">{v.insertionAUC.toFixed(3)}</td>
                    <td className="text-right">{v.lesionEnergy.toFixed(3)}</td>
                    <td className="text-right">{v.secondsPerImage !== undefined ? v.secondsPerImage.toFixed(1) : "—"}</td>
                  </tr>
                );
              }),
            )}
          </tbody>
        </table>
      </div>
      <div className="mt-4 grid gap-6 text-sm md:grid-cols-3">
        <Note className="text-sm">
          <strong className="text-ink">Deletion AUC</strong>: hide superpixels from most to least important and track the score relative to the original; a lower area means the
          method found regions the score truly depends on. The random baseline hides them in random order.
        </Note>
        <Note className="text-sm">
          <strong className="text-ink">Lesion energy</strong>: share of positive attribution inside the expert&apos;s outline. Chance level equals the average lesion area,{" "}
          {s.vit.chanceLesionEnergy.toFixed(3)} for these images.
        </Note>
        <Note className="text-sm">
          <strong className="text-ink">LIME vs SHAP agreement</strong> (Spearman rank correlation of superpixel weights): VM-UNet {s.vmunet.spearmanLimeShap.toFixed(2)}, ViT{" "}
          {s.vit.spearmanLimeShap.toFixed(2)}. On these {x.ids.length} images the masks score Dice {s.vmunet.dice.toFixed(1)}% (VM-UNet) and {s.vit.dice.toFixed(1)}% (ViT).
        </Note>
      </div>
      <Note className="mt-4">
        {x.ids.length} images is a small sample, so these are descriptions, not tests. The summary files inside each archive embed the other model&apos;s older XAI rows and are
        not used; every number above is recomputed from the model&apos;s own <code className="font-mono text-xs">xai_rows.csv</code>, whose Dice values match that run&apos;s
        per-image file.
      </Note>

      <h3 className="mt-16 font-sans text-xl font-semibold">The three illustrated cases</h3>
      <div className="mt-6 space-y-10">
        {exhibit.cases.map((c) => (
          <div key={c.id} id={`xai-${c.id}`}>
            <p className="font-mono text-sm">
              {c.id}{" "}
              <span className="font-sans text-muted">
                · Dice VM-UNet {(rv.get(c.id)!.dice * 100).toFixed(2)}%, ViT {(rt.get(c.id)!.dice * 100).toFixed(2)}% · LIME deletion AUC{" "}
                {rv.get(c.id)!.LIME_deletion_AUC.toFixed(3)} vs {rt.get(c.id)!.LIME_deletion_AUC.toFixed(3)}
              </span>
            </p>
            <div className="mt-3 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.55fr)] lg:items-end">
              {(["vmunet", "vit"] as const).map((m) => {
                const f = figure(c[m].explain);
                return (
                  <figure key={m} className="min-w-0">
                    <figcaption className="mb-1 text-sm">
                      <ModelName m={m} />{" "}
                      <span className="text-muted">
                        {m === "vmunet"
                          ? "· image, outlines, LIME map, LIME top-5, SHAP map, SHAP top-5 (colour bars in the original)"
                          : "· outlines, LIME map, SHAP map (no colour bar in the original)"}
                      </span>
                    </figcaption>
                    <a href={f.src} target="_blank" rel="noopener" className="block overflow-x-auto" aria-label={`Open the full-size ${m === "vmunet" ? "VM-UNet" : "ViT"} figure for ${c.id}`}>
                      <Img f={f} alt={`${m === "vmunet" ? "VM-UNet" : "ViT"} explanation figure for ${c.id}: LIME and SHAP superpixel maps, red supports the lesion score, blue lowers it.`} className="min-w-[560px] lg:min-w-0" />
                    </a>
                    <SourceTag>{f.source}</SourceTag>
                  </figure>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-16 grid gap-10 lg:grid-cols-2">
        <figure>
          <figcaption className="mb-2 text-sm font-semibold">
            Deletion curves, <ModelName m="vmunet" /> only
          </figcaption>
          <Img f={del} alt="VM-UNet deletion curves: lesion score relative to the original versus fraction of superpixels removed, for LIME, SHAP and random order." className="w-full max-w-lg" />
          <Note className="mt-2">
            Horizontal: fraction of superpixels removed, most important first. Vertical: remaining lesion score divided by the original. The notebook averaged the images explained
            in that session; the export does not record how many. The ViT archive has deletion AUCs but no curve points or figure, so no ViT curve is drawn.
          </Note>
          <SourceTag>{del.source}</SourceTag>
        </figure>
        <figure>
          <figcaption className="mb-2 text-sm font-semibold">
            Inside the encoder, <ModelName m="vit" /> only
          </figcaption>
          <Img f={im} alt="ViT attention maps at layers 3, 6, 9 and 12 for four test images, with the expert outline in white." className="w-full" />
          <table className="tnum mt-3 w-full text-sm">
            <caption className="sr-only">ViT attention lesion focus by layer</caption>
            <thead className="text-left text-xs text-muted">
              <tr className="border-b border-rule">
                <th scope="col" className="py-1 font-medium">Layer</th>
                <th scope="col" className="py-1 text-right font-medium">Lesion focus (mean)</th>
                <th scope="col" className="py-1 text-right font-medium">Top-20% inside lesion</th>
              </tr>
            </thead>
            <tbody>
              {exhibit.internalMaps.layers.map((l) => (
                <tr key={l.map} className="border-b border-faint">
                  <td className="py-1">{l.layer}</td>
                  <td className="text-right">{l.lesionFocusMean.toFixed(2)}</td>
                  <td className="text-right">{(l.top20InsideMean * 100).toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Note className="mt-2">
            Each map is the attention every patch receives, averaged over heads and over all query patches; it is not attention rollout. Lesion focus = mean map value inside the
            lesion ÷ outside (1 = no preference), over the same {exhibit.internalMaps.ids.length} images. The VM-UNet archive contains no internal maps, so none are shown.
          </Note>
          <SourceTag>{im.source}; xai/internal_maps_per_image.csv</SourceTag>
        </figure>
      </div>

      <h3 className="mt-16 font-sans text-xl font-semibold">Each run&apos;s own gallery</h3>
      <Note className="mt-2">
        Each notebook saved its own 3 best, 3 median and 3 worst test images by its own Dice. The selections differ, so the galleries are shown separately, not as pairs.
      </Note>
      <div className="mt-6 grid gap-8 md:grid-cols-2">
        {(["vmunet", "vit"] as const).map((m) => {
          const g = exhibit.galleries[m];
          const f = figure(g.figure);
          return (
            <details key={m} className="rounded border border-rule bg-paper p-4">
              <summary className="cursor-pointer text-sm">
                <ModelName m={m} /> gallery: {g.rows.map((r) => r.id).join(", ")}
              </summary>
              <Img f={f} alt={`${m === "vmunet" ? "VM-UNet" : "ViT"} gallery: image, ground truth mask and predicted mask for ${g.rows.map((r) => `${r.id} (${r.tag}, Dice ${r.dice.toFixed(1)})`).join(", ")}.`} className="mx-auto mt-3 w-full max-w-sm" />
              <SourceTag>{f.source}</SourceTag>
            </details>
          );
        })}
      </div>
    </Section>
  );
}
