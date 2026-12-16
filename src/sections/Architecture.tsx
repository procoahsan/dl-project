import { exhibit, figure } from "@/lib/data";
import { vitDiagram, vmunetDiagram } from "@/lib/architecture";
import { ModelName, Note, Section, Term } from "@/components/ui";
import ArchitectureLab from "@/components/ArchitectureLab";
import MixingConcept from "@/components/MixingConcept";
import PaperToCode from "@/components/PaperToCode";

export default function Architecture() {
  const a = exhibit.architecture;
  const c = exhibit.cases.find((k) => k.id === "ISIC_0014347") ?? exhibit.cases[0]!;
  const vitTokens = (a.vit.imgSize / a.vit.patch) ** 2;
  const mambaTokens = (a.vmunet.imgSize / a.vmunet.patch) ** 2;
  const fmt = (n: number) => n.toLocaleString("en-US");

  const rows = {
    vit: [
      { topic: "Input", paper: "3D volumes (MRI/CT), 3D patches (UNETR §3.1).", code: `2D RGB images at ${a.vit.imgSize}×${a.vit.imgSize}, 2D patches of ${a.vit.patch}×${a.vit.patch}.` },
      { topic: "Encoder start", paper: "Randomly initialised; no pre-trained weights (§4.3).", code: "Pre-trained google/vit-base-patch16-224-in21k (ImageNet-21k)." },
      { topic: "Positions", paper: "Learned 1D position embedding for the patch sequence (§3.1).", code: `Pre-trained 14×14 grid (224 px) interpolated to ${a.vit.imgSize / a.vit.patch}×${a.vit.imgSize / a.vit.patch} (interpolate_pos_encoding=True).` },
      { topic: "CLS token", paper: "No class token in the segmentation design (§3.1).", code: "Kept inside the encoder, removed before reshaping: t[:, 1:]." },
      { topic: "Decoder", paper: "Conv 3×3×3 + BatchNorm + ReLU, deconvolution upsampling (Fig. 2).", code: `Residual blocks with InstanceNorm and LeakyReLU(0.01), transposed-conv upsampling, width ${a.vit.featureSize} (ResBlock, UpBlock).` },
      { topic: "Output", paper: "1×1×1 conv with softmax over classes (§3.1).", code: "1×1 conv to one channel with sigmoid; threshold 0.5." },
    ],
    vmunet: [
      { topic: "Encoder", paper: `VSS blocks [2,2,2,2], channels C→8C, patch merging (§3.2).`, code: `depths ${a.vmunet.depths.join(",")}, dims ${a.vmunet.dims.join(", ")} (VSSM, VSSLayer).` },
      { topic: "Decoder", paper: "Asymmetric [2,2,2,1], patch expanding (§3.2).", code: `depths_decoder ${a.vmunet.depthsDecoder.join(",")} (VSSLayer_up, PatchExpand2D).` },
      { topic: "Skips", paper: "Simple addition (§3.2).", code: "layer_up(x + skip_list[-i]) for i = 1..3." },
      { topic: "Start", paper: "VMamba-S weights, ImageNet-1k (§4.2).", code: "VMamba-S checkpoint loaded into encoder and decoder (load_from)." },
      { topic: "Training", paper: "AdamW lr 1e-3, cosine T_max 50, min 1e-5, 300 epochs (§4.2).", code: "Same values; stopped by validation-loss patience 50 (Protocol)." },
      { topic: "Augmentation", paper: "Random flip and rotation (§4.2).", code: "Flips and rotation, each p = 0.5; angle drawn per sample (notebook comment notes the official code draws it once)." },
    ],
  };

  return (
    <Section
      id="architecture"
      inShort="Both models shrink the image to find the lesion, then grow it back to draw a full-size outline. The difference is the middle: VM-UNet scans the image in four directions, while ViT lets every patch look at every other patch. Press Play to watch data flow through each one."
      title="Two ways to let distant pixels talk."
      lede={
        <>
          Both are <Term def="encoder–decoder networks whose decoder reuses encoder features through skip connections, drawn as a U">U-shaped</Term>. They differ in
          how image regions exchange information and in what the decoder receives.
        </>
      }
    >
      <ArchitectureLab
        diagrams={{ vmunet: vmunetDiagram(a.vmunet), vit: vitDiagram(a.vit) }}
        input={figure(`input-${c.id}`)}
        outputs={{ vmunet: figure(c.vmunet.panel), vit: figure(c.vit.panel) }}
      />

      <h3 className="mt-16 font-sans text-xl font-semibold">How tokens mix</h3>
      <p className="mt-2 max-w-2xl text-muted">
        A <Term def="a small patch of the image represented as a list of numbers">token</Term> is the unit both models pass around. The animations are conceptual
        sketches on a toy 8×8 grid, not traces of the trained models.
      </p>
      <div className="mt-6">
        <MixingConcept />
      </div>
      <div className="mt-8 max-w-3xl">
        <table className="tnum w-full text-sm">
          <caption className="mb-2 text-left text-sm font-semibold">Token-mixing work grows differently with the number of tokens N</caption>
          <thead className="text-left text-xs text-muted">
            <tr className="border-b border-rule">
              <th scope="col" className="py-2 font-medium">Grid</th>
              <th scope="col" className="py-2 text-right font-medium">N</th>
              <th scope="col" className="py-2 text-right font-medium">4 scans: 4·N steps</th>
              <th scope="col" className="py-2 text-right font-medium">Attention: N² pairs</th>
            </tr>
          </thead>
          <tbody>
            {[
              { g: `ViT patch grid ${a.vit.imgSize / a.vit.patch}×${a.vit.imgSize / a.vit.patch}`, n: vitTokens },
              { g: `VM-UNet stage 1 ${a.vmunet.imgSize / a.vmunet.patch}×${a.vmunet.imgSize / a.vmunet.patch}`, n: mambaTokens },
            ].map((r) => (
              <tr key={r.g} className="border-b border-faint">
                <td className="py-2">{r.g}</td>
                <td className="text-right">{fmt(r.n)}</td>
                <td className="text-right">{fmt(4 * r.n)}</td>
                <td className="text-right">{fmt(r.n * r.n)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Note className="mt-3">
          Doubling N doubles scan work but quadruples attention pairs. This is why <ModelName m="vmunet" short /> can afford a fine 64×64 grid while{" "}
          <ModelName m="vit" short /> keeps 16×16. These counts ignore channel widths, MLPs, heads and decoders, so they are not the full-model FLOPs reported in
          Results, and they say nothing about speed on real hardware.
        </Note>
      </div>

      <h3 className="mt-16 font-sans text-xl font-semibold">Paper to code</h3>
      <p className="mt-2 max-w-2xl text-muted">
        What the notebooks changed from each original paper. Sources: UNETR (Hatamizadeh et al., WACV 2022) §3.1, §4.3 and Fig. 2; VM-UNet (Ruan, Li and Xiang) §3.2–3.4
        and §4.2; notebook functions named in each row. No equivalence with the papers&apos; reported numbers is claimed.
      </p>
      <div className="mt-6">
        <PaperToCode rows={rows} />
      </div>
    </Section>
  );
}
