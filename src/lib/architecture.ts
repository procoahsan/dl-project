import type { Exhibit } from "./schema";

export type Block = {
  id: string;
  step: number; // 0..11, shared timeline
  label: string;
  shape: string;
  purpose: string;
  code: string; // notebook symbol
  paper: string; // paper section
  x: number;
  y: number;
  w: number;
  h: number;
  kind: "io" | "enc" | "dec" | "op" | "skip";
};
export type Link = { from: string; to: string; skip?: boolean; step: number };
export type Diagram = { blocks: Block[]; links: Link[]; notes: string[] };

export const STEPS = 12;

const sq = (n: number) => `${n}×${n}`;

/** VM-UNet U-shape. Every dimension comes from exhibit.architecture (read from the notebook). */
export function vmunetDiagram(a: Exhibit["architecture"]["vmunet"]): Diagram {
  const S = a.imgSize;
  const r = [S / a.patch, S / a.patch / 2, S / a.patch / 4, S / a.patch / 8]; // 64, 32, 16, 8
  const [c1, c2, c3, c4] = a.dims as [number, number, number, number];
  const [d1, d2, d3, d4] = a.depths as [number, number, number, number];
  const [u1, u2, u3, u4] = a.depthsDecoder as [number, number, number, number];
  const W = 150;
  const H = 46;
  const ly = (lvl: number) => 70 + lvl * 78; // vertical level by resolution
  const blocks: Block[] = [
    { id: "in", step: 0, kind: "io", label: "Input image", shape: `${sq(S)}×3`, x: 20, y: 12, w: W, h: H,
      purpose: "The same dermoscopy image enters both networks. Pixels are min-max scaled per image to 0–255.",
      code: "normalize_img()", paper: "VM-UNet §4.2 (resize to 256×256)" },
    { id: "pe", step: 1, kind: "op", label: `Patch embed ${a.patch}×${a.patch}`, shape: `${sq(r[0]!)}×${c1}`, x: 20, y: ly(0), w: W, h: H,
      purpose: `A ${a.patch}×${a.patch} convolution with stride ${a.patch} turns each 4×4 pixel patch into one ${c1}-number token.`,
      code: "PatchEmbed2D", paper: "VM-UNet §3.2" },
    { id: "e1", step: 2, kind: "enc", label: `${d1}× VSS + merge`, shape: `${sq(r[0]!)}×${c1} → ${sq(r[1]!)}×${c2}`, x: 70, y: ly(1), w: W, h: H,
      purpose: "Visual State Space blocks mix information with SS2D scans; patch merging halves height and width and doubles channels.",
      code: "VSSLayer + PatchMerging2D", paper: "VM-UNet §3.2, §3.3" },
    { id: "e2", step: 3, kind: "enc", label: `${d2}× VSS + merge`, shape: `${sq(r[1]!)}×${c2} → ${sq(r[2]!)}×${c3}`, x: 120, y: ly(2), w: W, h: H,
      purpose: "Same block type at a coarser grid: each token now summarises a larger area of skin.", code: "VSSLayer + PatchMerging2D", paper: "VM-UNet §3.2" },
    { id: "e3", step: 4, kind: "enc", label: `${d3}× VSS + merge`, shape: `${sq(r[2]!)}×${c3} → ${sq(r[3]!)}×${c4}`, x: 170, y: ly(3), w: W, h: H,
      purpose: "Third stage; after merging the grid is 8×8 with 768 channels.", code: "VSSLayer + PatchMerging2D", paper: "VM-UNet §3.2" },
    { id: "e4", step: 5, kind: "enc", label: `${d4}× VSS`, shape: `${sq(r[3]!)}×${c4}`, x: 300, y: ly(4), w: W, h: H,
      purpose: "Deepest encoder stage, no merging. Its input is stored as the first skip.", code: "VSSLayer (downsample=None)", paper: "VM-UNet §3.2" },
    { id: "u1", step: 6, kind: "dec", label: `${u1}× VSS`, shape: `${sq(r[3]!)}×${c4}`, x: 470, y: ly(4), w: W, h: H,
      purpose: "First decoder stage works at 8×8 before any upsampling.", code: "VSSLayer_up (upsample=None)", paper: "VM-UNet §3.2" },
    { id: "u2", step: 7, kind: "dec", label: `+skip, expand, ${u2}× VSS`, shape: `${sq(r[3]!)}×${c4} → ${sq(r[2]!)}×${c3}`, x: 600, y: ly(3), w: W, h: H,
      purpose: "The stored 8×8 encoder features are ADDED (no extra parameters), then patch expanding doubles the grid and halves channels.",
      code: "layer_up(x + skip_list[-1]), PatchExpand2D", paper: "VM-UNet §3.2" },
    { id: "u3", step: 8, kind: "dec", label: `+skip, expand, ${u3}× VSS`, shape: `${sq(r[2]!)}×${c3} → ${sq(r[1]!)}×${c2}`, x: 650, y: ly(2), w: W, h: H,
      purpose: "Additive skip from the 16×16 encoder input, then expand to 32×32.", code: "layer_up(x + skip_list[-2])", paper: "VM-UNet §3.2" },
    { id: "u4", step: 9, kind: "dec", label: `+skip, expand, ${u4}× VSS`, shape: `${sq(r[1]!)}×${c2} → ${sq(r[0]!)}×${c1}`, x: 700, y: ly(1), w: W, h: H,
      purpose: "Last additive skip (32×32), expand to 64×64 with 96 channels.", code: "layer_up(x + skip_list[-3])", paper: "VM-UNet §3.2" },
    { id: "fe", step: 10, kind: "op", label: "Final expand ×4", shape: `${sq(S)}×${c1 / 4}`, x: 750, y: ly(0), w: W, h: H,
      purpose: "A linear layer and rearrangement turn each token back into a 4×4 block of pixels.", code: "Final_PatchExpand2D(dim_scale=4)", paper: "VM-UNet §3.2" },
    { id: "out", step: 11, kind: "io", label: "1×1 conv + sigmoid", shape: `${sq(S)}×1`, x: 750, y: 12, w: W, h: H,
      purpose: "One probability per pixel; pixels at or above 0.5 form the lesion mask.", code: "final_conv, torch.sigmoid", paper: "VM-UNet §3.2" },
  ];
  const links: Link[] = [
    ["in", "pe", 1], ["pe", "e1", 2], ["e1", "e2", 3], ["e2", "e3", 4], ["e3", "e4", 5], ["e4", "u1", 6],
    ["u1", "u2", 7], ["u2", "u3", 8], ["u3", "u4", 9], ["u4", "fe", 10], ["fe", "out", 11],
  ].map(([from, to, step]) => ({ from: from as string, to: to as string, step: step as number }));
  links.push({ from: "e4", to: "u2", skip: true, step: 7 }, { from: "e3", to: "u3", skip: true, step: 8 }, { from: "e2", to: "u4", skip: true, step: 9 });
  return {
    blocks,
    links,
    notes: [
      `Hierarchy ${r.map(sq).join(" → ")}; channels ${a.dims.join(", ")}.`,
      "Skips are additions. The 64×64 embedding output is stored in skip_list but never read (only skip_list[-1..-3] are used).",
      `SS2D scans each grid in four directions (state size ${a.dState}).`,
    ],
  };
}

/** ViT-B/16 2D UNETR: constant token grid in the encoder, multiscale decoder. */
export function vitDiagram(a: Exhibit["architecture"]["vit"]): Diagram {
  const S = a.imgSize;
  const g = S / a.patch; // 16
  const f = a.featureSize; // 16
  const T = g * g; // 256
  const [t1, t2, t3, t4] = a.taps as [number, number, number, number];
  const W = 140;
  const H = 46;
  const enc = (i: number) => 20 + i * 150;
  const ly = (lvl: number) => 70 + lvl * 78;
  const blocks: Block[] = [
    { id: "in", step: 0, kind: "io", label: "Input image", shape: `${sq(S)}×3`, x: 20, y: 12, w: W, h: H,
      purpose: "Same min-max scaled image; inside the model it is rescaled to −1..1 for the Google checkpoint.", code: "x / 127.5 - 1.0", paper: "UNETR §3.1 (3D volume in the paper)" },
    { id: "pe", step: 1, kind: "op", label: `Patches ${a.patch}×${a.patch} + CLS`, shape: `${T + 1}×${a.hidden}`, x: enc(0), y: ly(4), w: W, h: H,
      purpose: `${T} patch tokens of ${a.hidden} numbers plus one CLS token. Position embeddings trained for a 14×14 grid are interpolated to ${sq(g)}.`,
      code: "encoder.embeddings(x, interpolate_pos_encoding=True)", paper: "UNETR §3.1" },
    { id: "b1", step: 2, kind: "enc", label: `Blocks 1–${t1}`, shape: `${T + 1}×${a.hidden}`, x: enc(1), y: ly(4), w: W, h: H,
      purpose: `Pre-norm transformer blocks: ${a.heads} attention heads let every token compare itself with every other token. Output after block ${t1} is tapped (z${t1}).`,
      code: "ViTLayer ×3, taps.append(to_map(h))", paper: "UNETR §3.1, Eq. 4" },
    { id: "b2", step: 3, kind: "enc", label: `Blocks ${t1 + 1}–${t2}`, shape: `${T + 1}×${a.hidden}`, x: enc(2), y: ly(4), w: W, h: H,
      purpose: `Same token grid, same width. Tap z${t2}.`, code: "ViTLayer ×3", paper: "UNETR §3.1" },
    { id: "b3", step: 4, kind: "enc", label: `Blocks ${t2 + 1}–${t3}`, shape: `${T + 1}×${a.hidden}`, x: enc(3), y: ly(4), w: W, h: H,
      purpose: `Tap z${t3}.`, code: "ViTLayer ×3", paper: "UNETR §3.1" },
    { id: "b4", step: 5, kind: "enc", label: `Blocks ${t3 + 1}–${t4} + LN`, shape: `${T + 1}×${a.hidden}`, x: enc(4), y: ly(4), w: W, h: H,
      purpose: `Final blocks and LayerNorm give z${t4}.`, code: "ViTLayer ×3, encoder.layernorm", paper: "UNETR §3.1" },
    { id: "rs", step: 6, kind: "op", label: "Drop CLS, reshape", shape: `4 × ${sq(g)}×${a.hidden}`, x: enc(5), y: ly(4), w: W, h: H,
      purpose: `The CLS token is removed and the ${T} tokens are laid back on a ${sq(g)} grid, for each of the four taps.`,
      code: "t[:, 1:].transpose(1, 2).reshape(B, -1, H//16, W//16)", paper: "UNETR §3.1 (reshape)" },
    { id: "d8", step: 7, kind: "dec", label: "Up ×2, concat z9", shape: `${sq(g * 2)}×${8 * f}`, x: enc(5) - 20, y: ly(3), w: W, h: H,
      purpose: `z${t4} is upsampled by a transposed conv; z${t3} is projected to the same size; the two are CONCATENATED and refined by a residual block.`,
      code: "dec8(z12, skip9(z9))", paper: "UNETR §3.1, Fig. 2" },
    { id: "d4", step: 8, kind: "dec", label: "Up ×2, concat z6", shape: `${sq(g * 4)}×${4 * f}`, x: enc(5) - 40, y: ly(2), w: W, h: H,
      purpose: `z${t2} is upsampled twice to reach 64×64, then concatenated.`, code: "dec4(y, skip6(z6))", paper: "UNETR §3.1" },
    { id: "d2", step: 9, kind: "dec", label: "Up ×2, concat z3", shape: `${sq(g * 8)}×${2 * f}`, x: enc(5) - 60, y: ly(1), w: W, h: H,
      purpose: `z${t1} is upsampled three times to 128×128, then concatenated.`, code: "dec2(y, skip3(z3))", paper: "UNETR §3.1" },
    { id: "d1", step: 10, kind: "dec", label: "Up ×2, concat image", shape: `${sq(S)}×${f}`, x: enc(5) - 80, y: ly(0), w: W, h: H,
      purpose: "A small convolutional branch on the raw image supplies full-resolution detail that 16×16 patches cannot.", code: "dec1(y, skip0(x))", paper: "UNETR §3.1 (input skip)" },
    { id: "out", step: 11, kind: "io", label: "1×1 conv + sigmoid", shape: `${sq(S)}×1`, x: enc(5) - 80, y: 12, w: W, h: H,
      purpose: "One probability per pixel; threshold 0.5 gives the mask. The paper uses a multi-class softmax.", code: "head, torch.sigmoid", paper: "UNETR §3.1" },
    { id: "s9", step: 7, kind: "skip", label: `skip z${t3}`, shape: `${sq(g * 2)}×${8 * f}`, x: enc(3) + 10, y: ly(3), w: 112, h: 36,
      purpose: "Transposed conv ×2 projects tapped tokens to 32×32.", code: "SkipProjection(d, 8f, 0)", paper: "UNETR §3.1" },
    { id: "s6", step: 8, kind: "skip", label: `skip z${t2}`, shape: `${sq(g * 4)}×${4 * f}`, x: enc(2) + 10, y: ly(2), w: 112, h: 36,
      purpose: "Two upsampling steps with a residual block to 64×64.", code: "SkipProjection(d, 4f, 1)", paper: "UNETR §3.1" },
    { id: "s3", step: 9, kind: "skip", label: `skip z${t1}`, shape: `${sq(g * 8)}×${2 * f}`, x: enc(1) + 10, y: ly(1), w: 112, h: 36,
      purpose: "Three upsampling steps to 128×128.", code: "SkipProjection(d, 2f, 2)", paper: "UNETR §3.1" },
    { id: "s0", step: 10, kind: "skip", label: "raw-image branch", shape: `${sq(S)}×${f}`, x: enc(0) + 150, y: ly(0), w: 120, h: 36,
      purpose: "Residual conv block on the input pixels (InstanceNorm, LeakyReLU).", code: "skip0 = ResBlock(3, f)", paper: "UNETR §3.1" },
  ];
  const links: Link[] = [
    ["in", "pe", 1], ["pe", "b1", 2], ["b1", "b2", 3], ["b2", "b3", 4], ["b3", "b4", 5], ["b4", "rs", 6],
    ["rs", "d8", 7], ["d8", "d4", 8], ["d4", "d2", 9], ["d2", "d1", 10], ["d1", "out", 11],
  ].map(([from, to, step]) => ({ from: from as string, to: to as string, step: step as number }));
  links.push(
    { from: "b3", to: "s9", skip: true, step: 7 }, { from: "s9", to: "d8", skip: true, step: 7 },
    { from: "b2", to: "s6", skip: true, step: 8 }, { from: "s6", to: "d4", skip: true, step: 8 },
    { from: "b1", to: "s3", skip: true, step: 9 }, { from: "s3", to: "d2", skip: true, step: 9 },
    { from: "in", to: "s0", skip: true, step: 10 }, { from: "s0", to: "d1", skip: true, step: 10 },
  );
  return {
    blocks,
    links,
    notes: [
      `Encoder: ${T} patch tokens + CLS, ${a.hidden} wide, ${a.layers} pre-norm blocks, ${a.heads} heads. The token grid stays ${sq(g)} in every block.`,
      `Decoder resolutions: ${[g * 2, g * 4, g * 8, S].map(sq).join(" → ")}, joined by concatenation.`,
      `Taps after blocks ${a.taps.join(", ")}.`,
    ],
  };
}
