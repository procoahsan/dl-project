import { exhibit, figure } from "@/lib/data";
import { ModelName, Section } from "@/components/ui";
import CaseExplorer, { type ShowCase } from "@/components/CaseExplorer";

export default function Cases() {
  const dice = new Map(exhibit.perImage.map((r) => [r.id, r]));
  const showcases: ShowCase[] = exhibit.cases.map((c) => ({
    id: c.id,
    panes: (["vmunet", "vit"] as const).map((m) => ({
      model: m,
      panel: figure(c[m].panel),
      legend: figure(c[m].legend),
      dice: dice.get(c.id)![m],
    })),
  }));
  const fv = dice.get(exhibit.examples.favoursVit)!;
  const fm = dice.get(exhibit.examples.favoursVmunet)!;
  return (
    <Section
      id="cases"
      inShort="Pick a photo and compare the two outlines side by side. Zoom and drag work on both pictures at once. The table below has the score of every test photo, so you can find where each model did well or badly."
      title="Look at the outlines before the averages."
      lede={
        <>
          Three test images were explained by both runs, so each has a genuine figure from <ModelName m="vmunet" short /> and from <ModelName m="vit" short />. Every
          other image has its saved Dice score.
        </>
      }
    >
      <CaseExplorer showcases={showcases} rows={exhibit.perImage} examples={exhibit.examples} />
      <p className="mt-8 max-w-3xl text-sm leading-relaxed text-muted">
        Extremes cut both ways. On <span className="font-mono text-ink">{fv.id}</span> ViT scores {fv.vit.toFixed(2)}% and VM-UNet {fv.vmunet.toFixed(2)}%; on{" "}
        <span className="font-mono text-ink">{fm.id}</span> VM-UNet scores {fm.vmunet.toFixed(2)}% and ViT {fm.vit.toFixed(2)}%. No figure was exported for these two, so
        only their scores are available. Each run also saved its own best/median/worst gallery; those rows show different images for each model and are kept apart in the
        Explainability section.
      </p>
    </Section>
  );
}
