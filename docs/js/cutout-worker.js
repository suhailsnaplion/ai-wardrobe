// Finds the outline of one garment in a photo. Runs on the user's own device, away from the page so nothing stutters.
// It only decides which pixels to keep: colours and patterns are never redrawn.
import * as ort from "../vendor/cutout/ort.wasm.min.mjs";

const at = (f) => new URL(`../vendor/cutout/${f}`, import.meta.url).href;
ort.env.wasm.wasmPaths = { mjs: at("ort-wasm-simd-threaded.mjs"), wasm: at("ort-wasm-simd-threaded.wasm") };
ort.env.wasm.numThreads = 1;
let models;
const load = () => models ??= Promise.all(["vision_encoder_quantized.onnx", "prompt_encoder_mask_decoder_quantized.onnx"].map((f) => ort.InferenceSession.create(at(f))))
  .catch((e) => { models = null; throw e; });

const SIZE = 1024, LOW = 256;
/** The outline as 256 x 256 scores, where above zero means "this is the garment". `box` is in pixels of `image`. */
async function outline(image, box, kind) {
  const [see, find] = await load(), s = SIZE / Math.max(image.width, image.height);
  const w = Math.round(image.width * s), h = Math.round(image.height * s);
  const c = new OffscreenCanvas(SIZE, SIZE), g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(image, 0, 0, w, h);
  const px = g.getImageData(0, 0, SIZE, SIZE).data, n = SIZE * SIZE, input = new Float32Array(3 * n);
  const mean = [123.675, 116.28, 103.53], std = [58.395, 57.12, 57.375];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * SIZE + x;
    for (let k = 0; k < 3; k++) input[k * n + i] = (px[i * 4 + k] - mean[k]) / std[k];
  }
  const seen = await see.run({ pixel_values: new ort.Tensor("float32", input, [1, 3, SIZE, SIZE]) });

  // Ask about several spots inside the box at once, then keep the answer that fills the box best.
  const b = { x: box.x * s, y: box.y * s, w: box.w * s, h: box.h * s }, p = (u, v) => [b.x + b.w * u, b.y + b.h * v];
  const asks = kind === "pair"
    ? [[p(.18, .6), p(.18, .6), p(.3, .7)], [p(.82, .6), p(.82, .6), p(.7, .7)], [p(.25, .45), p(.2, .75), p(.3, .6)], [p(.75, .45), p(.8, .75), p(.7, .6)], [p(.2, .6), p(.8, .6), p(.5, .6)], [p(.5, .5), p(.35, .65), p(.65, .4)]]
    : kind === "legs"
    ? [[p(.5, .12), p(.3, .35), p(.7, .35)], [p(.5, .2), p(.25, .8), p(.75, .8)], [p(.3, .55), p(.7, .55), p(.5, .1)], [p(.5, .5), p(.5, .3), p(.5, .15)], [p(.35, .25), p(.65, .25), p(.5, .4)]]
    : [[p(.5, .5), p(.5, .3), p(.5, .7)], [p(.3, .35), p(.7, .35), p(.5, .6)], [p(.25, .5), p(.75, .5), p(.5, .15)], [p(.2, .3), p(.8, .3), p(.5, .85)], [p(.3, .75), p(.7, .75), p(.5, .35)]];
  // Spots just outside the box are marked as "not this".
  const no = [[b.x - 14, b.y - 14], [b.x + b.w + 14, b.y - 14], [b.x - 14, b.y + b.h + 14], [b.x + b.w + 14, b.y + b.h + 14]].map(([x, y]) => [Math.min(w - 2, Math.max(1, x)), Math.min(h - 2, Math.max(1, y))]);
  const pts = asks.flatMap((a) => [...a, ...no]).flat(), labels = asks.flatMap((a) => [...a.map(() => 1n), ...no.map(() => 0n)]);
  const out = await find.run({
    input_points: new ort.Tensor("float32", new Float32Array(pts), [1, asks.length, 7, 2]),
    input_labels: new ort.Tensor("int64", new BigInt64Array(labels), [1, asks.length, 7]),
    image_embeddings: seen.image_embeddings, image_positional_embeddings: seen.image_positional_embeddings,
  });
  const all = out.pred_masks.data, sure = out.iou_scores.data, area = LOW * LOW, k = LOW / SIZE;
  const B = { x0: b.x * k, y0: b.y * k, x1: (b.x + b.w) * k, y1: (b.y + b.h) * k };
  const judge = (m) => {
    const wide = Math.max(1, (B.y1 - B.y0) * .06), high = Math.max(1, (B.x1 - B.x0) * .06);      // ignore stray specks
    let inside = 0, total = 0, firm = 0, left = 0, x0 = LOW, y0 = LOW, x1 = 0, y1 = 0;
    const cols = new Uint16Array(LOW), rows = new Uint16Array(LOW);
    for (let y = 0; y < LOW; y++) for (let x = 0; x < LOW; x++) if (m[y * LOW + x] > 0) {
      total++; firm += m[y * LOW + x] > 1.5; left += x < (B.x0 + B.x1) / 2; cols[x]++; rows[y]++;
      if (x >= B.x0 - 2 && x <= B.x1 + 2 && y >= B.y0 - 2 && y <= B.y1 + 2) inside++;
    }
    if (!total) return { fit: 0, kept: 0, fill: 0, firm: 0, even: 0 };
    for (let i = 0; i < LOW; i++) { if (cols[i] > wide) { x0 = Math.min(x0, i); x1 = Math.max(x1, i + 1); } if (rows[i] > high) { y0 = Math.min(y0, i); y1 = Math.max(y1, i + 1); } }
    const iw = Math.max(0, Math.min(x1, B.x1) - Math.max(x0, B.x0)), ih = Math.max(0, Math.min(y1, B.y1) - Math.max(y0, B.y0));
    const both = iw * ih, box = (B.x1 - B.x0) * (B.y1 - B.y0);
    return { fit: both / ((x1 - x0) * (y1 - y0) + box - both || 1), kept: inside / total, fill: inside / box, firm: firm / total,      // firm: how much of it is certain
      even: kind === "pair" ? Math.min(1, 3 * Math.min(left, total - left) / Math.max(left, total - left)) : 1 };      // even: both shoes are there
  };
  const list = [];
  for (let i = 0; i < sure.length; i++) {
    const m = all.subarray(i * area, (i + 1) * area), j = judge(m);
    list.push({ m, sure: sure[i], ...j, score: j.fit * j.kept * (0.4 + 0.6 * sure[i]) * (0.3 + 0.7 * j.firm) * (0.3 + 0.7 * j.even) });
  }
  list.sort((x, y) => y.score - x.score);
  let best = list[0];
  // Pairs can come back as two halves: join them when that fills the box better.
  if (kind === "pair") for (const a of list) for (const o of list) {
    if (a === o || a.kept < .85 || o.kept < .85) continue;
    const m = a.m.map((v, i) => Math.max(v, o.m[i])), j = judge(m), score = j.fit * j.kept * (0.4 + 0.6 * Math.min(a.sure, o.sure)) * (0.3 + 0.7 * j.firm) * (0.3 + 0.7 * j.even);
    if (score > best.score + .04) best = { m, sure: Math.min(a.sure, o.sure), ...j, score };
  }
  // Average the answers that agree with the best one, which settles patches a single answer is unsure of.
  const same = (m) => { let both = 0, any = 0; for (let i = 0; i < area; i++) { const u = m[i] > 0, v = best.m[i] > 0; both += u && v; any += u || v; } return both / (any || 1); };
  const agree = [best, ...list.filter((x) => x.m !== best.m && x.kept > .85 && x.firm > .6 && same(x.m) > .8)].slice(0, 5);
  const flat = new Float32Array(area);
  for (const x of agree) for (let i = 0; i < area; i++) flat[i] += Math.max(-6, Math.min(6, x.m[i])) / agree.length;
  // A light blur removes the tool's fine chequered noise.
  const blur = (from, step) => { const to = new Float32Array(area); for (let i = 0; i < area; i++) to[i] = ((from[i - step] ?? from[i]) + 2 * from[i] + (from[i + step] ?? from[i])) / 4; return to; };
  const m = blur(blur(flat, 1), LOW);
  best = { ...best, ...judge(m), m };
  return { mask: best.m.slice(), sure: best.sure, fit: best.fit, kept: best.kept, fill: best.fill, firm: best.firm, even: best.even, w, h };
}

onmessage = async ({ data: { id, image, box, kind } }) => {
  try {
    const r = await outline(image, box, kind);
    postMessage({ id, ...r }, [r.mask.buffer]);
  } catch (e) { postMessage({ id, error: String(e?.message ?? e) }); } finally { image.close?.(); }
};
