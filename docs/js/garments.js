// The shared picture service: cuts garments out of photos and lays them out as one outfit board.
// Used by Outfit Combinations, Wardrobe Gap Analysis, Shop Before You Buy and the everyday outfit cards.

// One garment at a time: each helper needs a lot of memory, and two together can bring an ordinary laptop to a crawl.
const HELPERS = 1, PATIENCE = 120_000, MARK = "modo-cutting", WEEK = 7 * 864e5;
const note = (v) => { try { v ? localStorage.setItem(MARK, v) : localStorage.removeItem(MARK); } catch { /* private browsing */ } };
/**
 * Whether this device can lift garments off their backgrounds, which takes nearly 2 GB of memory. Most phones can't.
 * Cut-outs made on a computer still show everywhere. If a page closed halfway through one, that device is left alone for a week.
 */
export const able = () => {
  const memory = navigator.deviceMemory;
  let last = 0;
  try { last = Number(localStorage.getItem(MARK)); } catch { /* private browsing */ }
  if (Date.now() - last < WEEK && !helpers.length) return false;
  return matchMedia("(pointer: coarse)").matches ? memory >= 8 : !(memory < 8);
};
const helpers = [];
let count = 0;
function helper() {
  const free = helpers.find((h) => !h.jobs.size);
  if (free || helpers.length === HELPERS) return free ?? helpers.reduce((a, b) => a.jobs.size <= b.jobs.size ? a : b);
  const h = { jobs: new Map(), worker: new Worker(new URL("./cutout-worker.js?v=20261225s", import.meta.url), { type: "module" }) };
  h.worker.onmessage = ({ data }) => { const j = h.jobs.get(data.id); h.jobs.delete(data.id); data.error ? j?.no(new Error(data.error)) : j?.yes(data); };
  h.stop = (why) => {
    if (helpers.includes(h)) helpers.splice(helpers.indexOf(h), 1);
    h.worker.terminate();
    for (const j of h.jobs.values()) j.no(new Error(why || "The cut-out tool couldn't start."));
    h.jobs.clear();
  };
  h.worker.onerror = (e) => h.stop(e.message);
  helpers.push(h);
  return h;
}
const outline = (image, box, kind) => new Promise((yes, no) => {
  const h = helper(), id = ++count;
  // A device that can't cope gives up on this picture instead of leaving someone waiting.
  const timer = setTimeout(() => h.stop("Preparing that picture took too long."), PATIENCE * (h.jobs.size + 1));
  const over = () => { clearTimeout(timer); note(""); };
  note(String(Date.now()));
  h.jobs.set(id, { yes: (r) => { over(); yes(r); }, no: (e) => { over(); no(e); } });
  h.worker.postMessage({ id, image, box, kind }, [image]);
});
export const atOnce = HELPERS;
/** Frees the memory the cut-out tool uses, once there's nothing left to do. */
export const rest = () => { for (const h of helpers.filter((x) => !x.jobs.size)) { h.worker.terminate(); helpers.splice(helpers.indexOf(h), 1); } };

const OUT = 720;
// How much of its box a garment should fill. Less than this usually means most of it is hidden behind something else.
const LEAST = { pair: 0.16, small: 0.12, legs: 0.3 };
const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const toBlob = (c) => new Promise((yes, no) => c.toBlob((b) => b ? yes(b) : no(new Error("We couldn't prepare that picture.")), "image/webp", 0.9));

/**
 * Lifts one garment off its background. `box` is in fractions of the picture.
 * Returns a see-through picture, or a neat crop of the original when the garment can't be lifted reliably.
 */
export async function lift(img, box, kind = "") {
  const W = img.naturalWidth ?? img.width, H = img.naturalHeight ?? img.height, m = 0.12;
  const X = Math.max(0, (box.x - box.w * m) * W), Y = Math.max(0, (box.y - box.h * m) * H);
  const w = Math.min(W, (box.x + box.w * (1 + m)) * W) - X, h = Math.min(H, (box.y + box.h * (1 + m)) * H) - Y;
  const part = await createImageBitmap(img, Math.round(X), Math.round(Y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  const r = await outline(part, { x: box.x * W - X, y: box.y * H - Y, w: box.w * W, h: box.h * H }, kind);
  const reliable = r.sure > 0.72 && r.fit > 0.62 && r.kept > 0.86 && r.firm > 0.62 && r.even > 0.5 && r.fill > (LEAST[kind] ?? 0.36);
  const s = Math.min(2, OUT / Math.max(w, h)), cw = Math.round(w * s), ch = Math.round(h * s);
  const original = async () => {
    const k = Math.min(2, OUT / Math.max(box.w * W, box.h * H)), c = canvas(box.w * W * k, box.h * H * k);
    c.getContext("2d").drawImage(img, box.x * W, box.y * H, box.w * W, box.h * H, 0, 0, c.width, c.height);
    return { blob: await toBlob(c), width: c.width, height: c.height, clean: false, quality: r };
  };
  if (!reliable) return original();
  // Stretch the outline to full size, softening only the last pixel or two of the edge.
  const mw = r.w / 4, mh = r.h / 4, a = new Float32Array(cw * ch), L = 256;
  for (let y = 0; y < ch; y++) {
    const v = Math.max(0, Math.min(mh - 1.001, (y + .5) / ch * mh - .5)), y0 = Math.floor(v), fy = v - y0;
    for (let x = 0; x < cw; x++) {
      const u = Math.max(0, Math.min(mw - 1.001, (x + .5) / cw * mw - .5)), x0 = Math.floor(u), fx = u - x0, i = y0 * L + x0;
      a[y * cw + x] = (r.mask[i] * (1 - fx) + r.mask[i + 1] * fx) * (1 - fy) + (r.mask[i + L] * (1 - fx) + r.mask[i + L + 1] * fx) * fy;
    }
  }
  // Drop stray specks, keeping every part at least a tenth the size of the largest.
  const tag = new Int32Array(cw * ch), sizes = [0], stack = [];
  for (let i = 0; i < a.length; i++) {
    if (a[i] <= 0 || tag[i]) continue;
    const t = sizes.push(0) - 1;
    stack.push(i); tag[i] = t;
    while (stack.length) {
      const j = stack.pop(), x = j % cw;
      sizes[t]++;
      for (const q of [x > 0 ? j - 1 : -1, x < cw - 1 ? j + 1 : -1, j - cw, j + cw]) if (q >= 0 && q < a.length && !tag[q] && a[q] > 0) { tag[q] = t; stack.push(q); }
    }
  }
  const big = Math.max(...sizes) / 10, full = canvas(cw, ch), g = full.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high";
  g.drawImage(img, X, Y, w, h, 0, 0, cw, ch);
  const d = g.getImageData(0, 0, cw, ch);
  let x0 = cw, y0 = ch, x1 = 0, y1 = 0;
  for (let i = 0; i < a.length; i++) {
    const on = a[i] > 0 && sizes[tag[i]] >= big ? Math.min(1, a[i] / 0.9) : 0;
    d.data[i * 4 + 3] = Math.round(on * 255);
    if (on > .3) { const x = i % cw, y = (i - x) / cw; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
  }
  // If trimming left only part of the garment, the original photo shows it better.
  if (x1 - x0 < box.w * W * s * .55 || y1 - y0 < box.h * H * s * .55) return original();
  g.putImageData(d, 0, 0);
  const c = canvas(x1 - x0, y1 - y0);
  c.getContext("2d").drawImage(full, -x0, -y0);
  return { blob: await toBlob(c), width: c.width, height: c.height, clean: true, quality: r };
}

// ---------- laying an outfit out ----------
// Each spot is [left, top, width, height] on a 400 x 480 sheet. Real-life proportions, so trousers are longer than tops.
const SHEETS = {
  plain: { top: [14, 22, 206, 214], bottom: [214, 66, 170, 344], shoes: [28, 338, 170, 118], extra: [[34, 246, 80, 82], [122, 246, 80, 82], [300, 14, 84, 48]] },
  layered: { layer: [10, 16, 206, 226], top: [212, 14, 178, 172], bottom: [226, 190, 152, 248], shoes: [24, 352, 172, 112], extra: [[26, 252, 84, 88], [122, 252, 84, 88], [350, 200, 44, 60]] },
  whole: { whole: [22, 20, 216, 440], layer: [234, 18, 154, 186], shoes: [236, 344, 150, 112], extra: [[244, 222, 68, 106], [318, 222, 68, 106], [250, 30, 120, 150]] },
};
/**
 * Places pieces on the sheet. Each piece is { slot, w, h } with w and h only used for their shape.
 * Returns the same pieces with a snug box, in percent of the sheet.
 */
export function arrange(pieces) {
  const has = (s) => pieces.some((p) => p.slot === s), sheet = has("whole") ? SHEETS.whole : has("layer") ? SHEETS.layered : SHEETS.plain, taken = new Set();
  let n = 0;
  return pieces.flatMap((p) => {
    const spot = sheet[p.slot] && p.slot !== "extra" && !taken.has(p.slot) ? sheet[p.slot] : sheet.extra[n++];
    if (!spot) return [];
    taken.add(p.slot);
    const [x, y, w, h] = spot, k = Math.min(w / p.w, h / p.h), W = p.w * k, H = p.h * k;
    // Tops hang from the top of their spot, shoes stand on the bottom of theirs.
    const Y = p.slot === "shoes" ? y + h - H : ["top", "layer", "bottom"].includes(p.slot) ? y + (h - H) * .3 : y + (h - H) / 2;
    return [{ ...p, left: (x + (w - W) / 2) / 4, top: Y / 4.8, width: W / 4, height: H / 4.8 }];
  });
}
// Leaving the page on purpose isn't a crash.
addEventListener("pagehide", () => { if (helpers.some((h) => h.jobs.size)) note(""); });
