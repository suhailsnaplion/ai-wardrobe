// The outfit engine. The same clothes always give the same answer: no guessing, no AI, no cost.
// It reads each item's saved details, builds every wearable combination and scores how well the pieces go together.

const has = (text, words) => new RegExp(`(^|[^a-z])(${words})(?![a-z])`, "i").test(text);

// ---------- colour ----------
// name: [hue 0-360 or null for a neutral, lightness 0-100]
const COLOURS = {
  "off white|off-white|ivory|cream|ecru": [null, 93, "white"], "light gr[ae]y|silver|clear": [null, 78, "grey"], "dark gr[ae]y|charcoal|gunmetal": [null, 28, "grey"],
  "navy blue|navy|midnight|dark blue": [null, 18, "navy"], "light blue|sky blue|powder blue|baby blue|pale blue": [210, 78, "light blue"], "sage green|sage|mint": [120, 72, "green"],
  "dusty rose|dusty pink|blush|rose": [350, 74, "pink"], "burgundy|maroon|wine|oxblood|dark red": [345, 24, "maroon"], "olive green|olive|khaki green|army": [70, 36, "olive"],
  "dark green|forest green|bottle green|emerald": [145, 26, "green"], "royal blue|cobalt": [222, 42, "blue"], "off black|black": [null, 8, "black"], "white": [null, 98, "white"],
  "gr[ae]y": [null, 55, "grey"], "beige|sand|stone|khaki|camel|taupe|nude|oatmeal": [null, 74, "beige"], "light brown|tan": [null, 62, "tan"], "dark brown|chocolate|brown|cognac": [null, 30, "brown"],
  "denim|indigo": [215, 34, "blue"], "teal|turquoise|aqua": [182, 42, "teal"], "blue": [215, 45, "blue"], "green": [130, 38, "green"], "mustard": [45, 52, "mustard"],
  "gold|golden": [45, 55, "gold"], "yellow": [52, 68, "yellow"], "rust|terracotta|copper|bronze": [18, 42, "rust"], "peach|coral|salmon": [14, 72, "peach"], "orange": [27, 55, "orange"],
  "magenta|fuchsia|hot pink": [325, 50, "pink"], "pink": [345, 76, "pink"], "lavender|lilac|mauve": [270, 76, "lavender"], "purple|violet|plum": [280, 34, "purple"], "red|crimson|scarlet": [0, 44, "red"], "dark": [null, 12, "black"],
};
/** Every colour named in a piece of text, in the order they appear. */
export function coloursIn(text) {
  const found = [];
  let left = String(text ?? "").toLowerCase();
  for (const [words, [hue, light, name]] of Object.entries(COLOURS)) {
    const re = new RegExp(`(^|[^a-z])(${words})(?![a-z])`), m = left.match(re);
    if (!m) continue;
    if (!found.some((f) => f.name === name)) found.push({ name, hue, light, at: m.index });
    left = left.replace(re, (all) => " ".repeat(all.length));
  }
  return found.sort((a, b) => a.at - b.at);
}

// ---------- what an item is ----------
/** The everyday name for a garment, so "Straight-leg trousers" and "Suit trousers" are both just trousers. */
const NOUNS = [
  ["hoodie|hooded sweatshirt", "hoodie"], ["t-shirt|tee|tshirt", "T-shirt"], ["polo", "polo"], ["henley", "henley"], ["sweatshirt", "sweatshirt"], ["sweater|jumper|pullover|cardigan", "knit"], ["tank", "tank top"], ["blouse", "blouse"],
  ["jeans", "jeans"], ["shorts", "shorts"], ["joggers|jogger|sweatpants|trackpants|track pants", "joggers"], ["cargo|cargos", "cargos"], ["skirt", "skirt"], ["leggings", "leggings"], ["chinos|trousers|slacks|pants", "trousers"],
  ["overshirt", "overshirt"], ["waistcoat|vest|gilet", "waistcoat"], ["puffer", "puffer"], ["suit|tuxedo|blazer", "suit jacket"], ["overcoat|trench|coat|parka", "coat"], ["jacket", "jacket"],
  ["slide|slides|sandals|flip flops|flip-flops|slippers|chappal|chappals", "sandals"], ["sneakers|sneaker|trainers", "sneakers"], ["boots|boot", "boots"], ["loafers|loafer", "loafers"], ["dress shoes|oxford|oxfords|derby|brogues|lace-up", "dress shoes"], ["shirt|button-up|button-down", "shirt"],
];
const nounOf = (i) => { const t = `${i.type ?? ""}`; return (NOUNS.find(([w]) => has(t, w)) ?? NOUNS.find(([w]) => has(`${i.title ?? ""}`, w)))?.[1] ?? (t.trim().toLowerCase() || "piece"); };
/** Reads one catalogue item (or a product being considered) into plain facts the rules can use. */
export function read(i) {
  const type = `${i.type ?? ""} ${i.title ?? ""}`, all = `${type} ${i.pattern ?? ""} ${i.fabric ?? ""} ${(i.tags ?? []).join(" ")}`;
  const cols = coloursIn(i.colour).length ? coloursIn(i.colour) : coloursIn(i.title);
  let slot = { "Shirts and Tops": "top", Bottoms: "bottom", Jackets: "layer", Shoes: "shoes", Accessories: "extra", Other: "none", "Ethnic Wear": "top" }[i.category] ?? "none";
  const ethnic = i.category === "Ethnic Wear" || has(type, "kurta|kurti|sherwani|saree|sari|lehenga|salwar|churidar|dhoti|nehru|bandhgala|anarkali|dupatta|jutti|juttis|mojari|kolhapuri|kolhapuris|ethnic|patiala|palazzo suit");
  if (i.category === "Ethnic Wear") {
    if (has(type, "saree|sari|lehenga|anarkali|gown|suit set|kurta set|kurta pyjama|kurta pajama|sharara set")) slot = "whole";
    else if (has(type, "churidar|salwar|pyjama|pyjamas|pajama|pajamas|dhoti|patiala|palazzo|palazzos|sharara|pants|trousers|leggings")) slot = "bottom";
    else if (has(type, "nehru|waistcoat|bandi|jacket|shrug")) slot = "layer";
    else if (has(type, "jutti|juttis|mojari|mojaris|kolhapuri|kolhapuris|shoes|sandals|chappal|chappals")) slot = "shoes";
    else if (has(type, "dupatta|stole|turban|pagri|safa|jewellery|necklace|earrings|bangles")) slot = "extra";
  } else if (i.category === "Other" && has(type, "dress|gown|jumpsuit|dungarees|dungaree|romper|playsuit|co-ord|coord")) slot = "whole";
  if (slot === "layer" && has(type, "waistcoat|vest|gilet") && !ethnic) i = { ...i, _vest: true };

  // 1 is loungewear, 5 is black tie
  let formal = 2.5;
  const rules = [
    ["tuxedo|bow tie|sherwani|lehenga|gown", 5], ["suit|blazer|dress shirt|dress shoes|oxford shoes|oxfords|derby|derbies|brogues|tie|waistcoat|heels|pumps|bandhgala|saree|sari|cufflinks", 4.2],
    ["loafers|monk|formal|trousers|slacks|pencil skirt|blouse|lace-up|low-heeled|nehru|anarkali|kurta set", 3.6], ["chinos|button-up|button-down|shirt|polo|overshirt|chelsea|kurta|dress|skirt|midi|cardigan|trench|overcoat|henley|boots|watch|wristwatch", 3],
    ["jeans|denim|sweater|jumper|bomber|jacket|kolhapuri|sandals|cap", 2.2], ["t-shirt|tee|tshirt|sneakers|sneaker|trainers|shorts|puffer|cargo|cargos|smartwatch|backpack|tank", 1.8],
    ["hoodie|sweatshirt|hooded|joggers|jogger|track|trackpants|slides|slide|flip flops|flip-flops|slippers|crocs|sweatpants|gym|sports", 1.2],
  ];
  // The most telling word wins: a "graphic t-shirt" is a tee, a "suit jacket" is a suit.
  const order = has(type, "t-shirt|tee|tshirt|hoodie|hooded|sweatshirt|slide|slides|puffer") ? [...rules].reverse() : rules;
  for (const [w, v] of order) if (has(type, w)) { formal = v; break; }
  if (has(all, "graphic|distressed|ripped")) formal = Math.min(formal, 1.7);

  const plain = !i.pattern || has(i.pattern, "plain|solid|none|unpatterned") || i.pattern === "Plain";
  const loud = !plain && has(all, "graphic|floral|print|printed|animal|leopard|camo|camouflage|tie-dye|abstract|geometric|paisley|embroidered|colour-block|color-block|logo|patchwork|tropical");
  const kind = slot !== "extra" ? null
    : has(type, "belt") ? "belt" : has(type, "smartwatch|watch|wristwatch") ? "watch" : has(type, "bow tie|tie|necktie") ? "tie" : has(type, "sunglasses") ? "sunglasses" : has(type, "glasses|eyeglasses|spectacles") ? "glasses"
    : has(type, "bag|backpack|tote|clutch|purse|handbag|sling") ? "bag" : has(type, "necklace|chain|ring|bracelet|earrings|jewellery|bangles|pendant") ? "jewellery" : has(type, "cap|hat|beanie") ? "hat" : has(type, "scarf|stole|dupatta|muffler") ? "scarf" : "other";
  // Two pieces with the same `twin` look the same when worn: the same plain white tee photographed four times is one tee.
  const noun = nounOf(i), sleeves = has(type, "sleeveless|tank") ? "none" : has(type, "short-sleeve|short-sleeved|short sleeve|half-sleeve") || noun === "T-shirt" ? "short" : "";
  const twin = !cols.length ? `${i.id}` : [slot, noun, sleeves, cols.map((c) => c.name).join("+"), plain ? "" : `${i.pattern}`.toLowerCase(), loud ? `${i.title}`.toLowerCase() : ""].join("/");
  return {
    id: i.id, item: i, noun, sleeves, twin, slot, ethnic, formal, cols, main: cols[0] ?? { name: "", hue: null, light: 50 }, busy: plain ? 0 : loud ? 2 : 1, kind,
    warm: has(all, "puffer|down|wool|woollen|parka|overcoat|fleece|thermal|quilted|sherpa") ? 3 : has(all, "hoodie|hooded|sweater|jumper|sweatshirt|jacket|blazer|leather|corduroy|flannel|knit") ? 2 : has(all, "shorts|sleeveless|short-sleeve|short-sleeved|linen|tank|slides|sandals|half-sleeve") ? 0 : 1,
    sleeveless: has(type, "sleeveless|tank|waistcoat"), vest: i._vest === true, hooded: has(type, "hoodie|hooded"), open: has(type, "slide|slides|sandals|flip flops|flip-flops|slippers"), short: has(type, "shorts"),
    suit: has(type, "suit|tuxedo"), season: i.season ?? [], occasion: i.occasion ?? [], festive: ethnic || has(all, "festive|embroidered|silk|sequin|velvet"),
  };
}

// ---------- how well two pieces go together ----------
/** -1 clashes, 0 fine, 1 lovely. */
export function colourMatch(a, b) {
  const x = a.main, y = b.main;
  if (!x.name || !y.name) return 0;
  const gap = Math.abs(x.light - y.light);
  if (x.hue === null && y.hue === null) {
    const warm = (c) => ["beige", "tan", "brown"].includes(c.name);
    if (x.name === y.name) return ["black", "white"].includes(x.name) ? .45 : .2;
    if ((x.name === "black" && y.name === "navy") || (x.name === "navy" && y.name === "black")) return -.1;
    if ((x.name === "black" && y.name === "brown") || (y.name === "black" && x.name === "brown")) return -.05;
    if (warm(x) && warm(y)) return gap > 20 ? .6 : .2;
    return gap > 45 ? 1 : gap > 20 ? .7 : .25;
  }
  if (x.hue === null || y.hue === null) return gap > 25 ? .8 : .4;                      // a colour with a neutral
  const turn = Math.min(Math.abs(x.hue - y.hue), 360 - Math.abs(x.hue - y.hue));
  if (turn < 15) return gap > 25 ? .65 : .05;                                           // tonal, if far enough apart in depth
  if (turn < 45) return .3;
  if (turn > 150) return Math.min(x.light, y.light) < 40 || Math.max(x.light, y.light) > 70 ? .35 : -.3;
  return Math.min(x.light, y.light) < 38 || Math.max(x.light, y.light) > 72 ? -.1 : -.6;
}

/** Why a set of pieces can't be worn together, or null. */
function clash(p) {
  const of = (s) => p.find((x) => x.slot === s), top = of("top") ?? of("whole"), bottom = of("bottom"), shoes = of("shoes"), layer = of("layer");
  const forms = p.filter((x) => x.slot !== "extra").map((x) => x.formal);
  if (Math.max(...forms) - Math.min(...forms) > 2.45) return "too dressy next to too casual";
  if (shoes?.open && p.some((x) => x !== shoes && x.formal >= 3.6)) return "open shoes with formal clothes";
  if (layer?.hooded && top?.hooded) return "two hoods";
  if (layer?.suit && (top?.hooded || top?.sleeveless || bottom?.short)) return "a suit jacket with sportswear";
  if (layer?.vest && !layer.ethnic && (top?.sleeveless || top?.formal < 2.5)) return "a waistcoat needs a shirt";
  if ((layer?.suit || (layer?.vest && !layer.ethnic)) && top && (top.busy === 2 || (top.noun === "shirt" && top.sleeves === "short"))) return "tailoring over a printed or short-sleeved shirt";
  if (layer && layer.warm === 3 && (bottom?.short || shoes?.open)) return "winter coat with summer pieces";
  if (layer && top?.sleeveless && top.hooded) return "a sleeveless hoodie under a jacket";
  if (top?.ethnic && layer && !layer.ethnic) return "a western jacket over ethnic wear";
  if (layer?.ethnic && !top?.ethnic && top?.formal < 2.8) return "a Nehru jacket needs a shirt or kurta";
  if (top?.ethnic && shoes && has(`${shoes.item.type}`, "sneakers|slides|slide|running")) return "sports shoes with ethnic wear";
  if (top?.ethnic && bottom?.short) return "shorts with ethnic wear";
  if (bottom?.ethnic && top && !top.ethnic) return "ethnic bottoms with a western top";
  if (p.filter((x) => x.busy === 2).length > 1) return "two loud patterns";
  return null;
}

export const OCCASIONS = ["Casual", "Office", "Date", "Party", "Festive", "Travel"];
/** How well a set of pieces suits each occasion, from 0 to 1. */
function occasions(p, formal, top) {
  const said = (o) => p.filter((x) => x.occasion.includes(o)).length / p.length, near = (v, w) => Math.max(0, 1 - Math.abs(formal - v) / w), between = (a, b, w) => Math.max(0, 1 - Math.max(0, a - formal, formal - b) / w);
  const short = p.some((x) => x.short || x.open), ethnic = top.ethnic, r = {
    Casual: Math.max(near(2, 1.3), said("Casual") * .9) * (formal > 3.7 ? .3 : 1),
    Office: Math.max(between(3, 4.25, .9), said("Office") * .85) * (short || p.some((x) => x.hooded) ? 0 : 1) * (formal < 2.6 ? .4 : 1),
    Date: near(3, 1.2) * (short ? .3 : 1) * (p.some((x) => x.hooded) ? .5 : 1),
    Party: Math.max(between(3.2, 5, 1.2) * (p.some((x) => ["black", "maroon", "navy", "red", "white"].includes(x.main.name)) ? .85 : .55), said("Party") * .95) * (short ? .2 : 1),
    Festive: ethnic ? 1 : Math.min(.65, said("Festive") * .9) * (short ? 0 : 1),
    Travel: near(1.9, 1.1) * (p.some((x) => x.suit) ? 0 : 1),
  };
  return r;
}
const SEASONS = ["Summer", "Monsoon", "Autumn", "Winter", "Spring"];

/** Scores a set of pieces out of 100 and says why. */
export function score(p) {
  const main = p.filter((x) => x.slot !== "extra"), top = p.find((x) => x.slot === "top" || x.slot === "whole") ?? p[0], of = (s) => p.find((x) => x.slot === s);
  const pairs = [["top", "bottom", 1.5], ["layer", "top", 1.2], ["layer", "bottom", 1], ["bottom", "shoes", .8], ["whole", "shoes", 1.2], ["whole", "layer", 1.2], ["top", "shoes", .3], ["layer", "shoes", .3]];
  let sum = 0, weight = 0, worst = 1;
  for (const [a, b, w] of pairs) if (of(a) && of(b)) { const m = colourMatch(of(a), of(b)); sum += m * w; weight += w; if (w >= 1) worst = Math.min(worst, m); }
  const colour = weight ? sum / weight : .4, forms = main.map((x) => x.formal), formal = forms.reduce((a, b) => a + b, 0) / forms.length;
  const spread = Math.max(...forms) - Math.min(...forms), bright = main.filter((x) => x.main.hue !== null).map((x) => x.main.name), many = new Set(bright).size;
  const loud = main.filter((x) => x.busy).length, warm = main.map((x) => x.warm);
  let s = 66 + colour * 20 + Math.min(0, worst) * 14 + (1.1 - spread) * 7 - Math.max(0, many - 2) * 8 - Math.max(0, loud - 1) * 9;
  if (loud === 1) s += 2;
  const shared = SEASONS.filter((x) => main.every((q) => !q.season.length || q.season.includes(x)));
  if (!shared.length) s -= 7;
  if (Math.max(...warm) === 3 && Math.min(...warm) === 0) s -= 8;
  if (of("layer")?.suit && of("bottom")) s += of("bottom").suit && of("bottom").main.name === of("layer").main.name ? 10 : of("bottom").formal < 2.5 ? -4 : 0;
  const suits = occasions(main, formal, top), best = OCCASIONS.filter((o) => suits[o] >= .55).sort((a, b) => suits[b] - suits[a]).slice(0, 3);
  return {
    score: Math.max(5, Math.min(98, Math.round(s))), formal, colour, spread, loud, season: shared.length ? shared : [], suits,
    occasions: best.length ? best : [OCCASIONS.reduce((a, b) => suits[b] > suits[a] ? b : a)],
  };
}

/** How many different pieces of each kind someone needs before outfits are worth making. Change the numbers here.
    Jackets (layer) are left out on purpose: they are optional. */
export const LEAST = { top: 4, bottom: 4, shoes: 4 };
/** What someone has towards that. Pieces that look the same count once, however often they were photographed. */
export function stock(items, least = LEAST) {
  const root = (i) => items.find((x) => x.id === i.duplicate_of) ?? i;
  const all = items.filter((i) => !i.waiting).map((i) => ({ ...read(root(i)), title: root(i).title }));
  const rows = Object.entries(least).map(([slot, need]) => {
    // A dress or a full ethnic set does the job of both a top and a bottom.
    const groups = new Map();
    for (const x of all) if (x.slot === slot || (x.slot === "whole" && ["top", "bottom"].includes(slot))) groups.set(x.twin, [...groups.get(x.twin) ?? [], x]);
    return { slot, need, have: groups.size, repeats: [...groups.values()].filter((g) => g.length > 1).map((g) => ({ title: g[0].title, times: g.length })) };
  });
  return { rows, ready: rows.every((r) => r.have >= r.need) };
}

export const keyOf = (ids) => [...ids].sort().join("|");
export const GOOD = 75;       // below this, two people would probably disagree about the outfit

/** Builds every wearable combination from a list of items. With `must`, only those that use that item. */
export function combine(items, { must = null, min = GOOD } = {}) {
  const all = items.map(read), by = (s) => all.filter((x) => x.slot === s), shoes = by("shoes"), layers = by("layer"), out = [], seen = new Set();
  const need = must && all.find((x) => x.id === must);
  if (must && (!need || need.slot === "none")) return [];
  if (need?.slot === "extra") return [];
  const keep = (list, slot) => need?.slot === slot ? [need] : list;
  const bases = [
    ...keep(by("top"), "top").flatMap((t) => need?.slot === "whole" ? [] : keep(by("bottom"), "bottom").map((b) => [t, b])),
    ...(need && ["top", "bottom"].includes(need.slot) ? [] : keep(by("whole"), "whole").map((w) => [w])),
  ];
  for (const base of bases) {
    if (clash(base)) continue;
    for (const s of shoes.length ? keep(shoes, "shoes") : [null]) {
      const worn = s ? [...base, s] : base;
      if (clash(worn)) continue;
      for (const l of need?.slot === "layer" ? [need] : [null, ...layers]) {
        const p = l ? [...worn, l] : worn;
        if (l && clash(p)) continue;
        const r = score(p);
        if (r.score < min) continue;
        const ids = p.map((x) => x.id), key = keyOf(ids);
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ key, ids, parts: p, ...r });
      }
    }
  }
  return out.sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : 1));
}

/** What makes two outfits the same to the eye: the same top with the same bottom. Other shoes or a jacket don't make it new. */
export const lookOf = (parts) => parts.filter((x) => ["top", "bottom", "whole"].includes(x.slot)).map((x) => x.twin).sort().join(" & ");

/** Every look once, in its best version. Versions about as good take turns, so all the shoes and jackets get worn. */
export function looks(combos, prefer = new Set()) {
  const groups = new Map(), used = new Map(), out = [], turn = (x) => (x ? used.get(x.twin) ?? 0 : 0);
  for (const c of combos) { const k = lookOf(c.parts); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); }
  for (const list of groups.values()) {
    const top = Math.max(...list.map((c) => c.score)), of = (c, s) => c.parts.find((x) => x.slot === s);
    const rate = (c) => c.score - turn(of(c, "shoes")) * 2 - turn(of(c, "layer")) * 2;
    const best = list.find((c) => prefer.has(c.key)) ?? list.filter((c) => c.score >= top - 8).reduce((a, b) => (rate(b) > rate(a) ? b : a));
    for (const s of ["shoes", "layer"]) { const x = of(best, s); if (x) used.set(x.twin, turn(x) + 1); }
    out.push(best);
  }
  return out.sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : 1));
}

/** Adds up to two finishing touches the person already owns. They never change which combination it is. */
export function finish(combo, items) {
  const extras = items.map(read).filter((x) => x.slot === "extra"), leather = combo.parts.find((x) => x.slot === "shoes")?.main.name, picks = [];
  const ethnic = combo.parts.some((x) => x.ethnic), topless = combo.parts.some((x) => x.slot === "whole");
  const rate = (x) => {
    if (x.kind === "belt") return topless || ethnic || combo.formal < 2.4 ? 0 : 2 + (x.main.name === leather ? 1.5 : 0);
    if (x.kind === "watch") return 2.2 - Math.abs(x.formal - combo.formal) * .6;
    if (x.kind === "tie") return combo.formal >= 4 && !ethnic ? 2 : 0;
    if (x.kind === "sunglasses") return combo.formal < 3 && !combo.season.every((s) => s === "Winter") ? 1.6 : 0;
    if (x.kind === "bag" || x.kind === "jewellery" || x.kind === "scarf") return 1.2;
    return x.kind === "hat" && combo.formal < 2.2 ? 1.1 : 0;
  };
  for (const x of extras.map((e) => [rate(e), e]).filter(([r]) => r > 1).sort((a, b) => b[0] - a[0] || (a[1].id < b[1].id ? -1 : 1))) {
    if (picks.length < 2 && !picks.some((q) => q.kind === x[1].kind)) picks.push(x[1]);
  }
  return picks.map((x) => x.id);
}

/** Puts the best first, but spreads the clothes out so the first page isn't the same trousers twelve times. */
export function spread(combos, count, { liked = [], disliked = [] } = {}) {
  const used = new Map(), left = combos.slice(0, 1500), out = [];
  const near = (c, sets) => sets.filter((s) => c.ids.filter((i) => s.includes(i)).length >= 2).length;
  const base = new Map(left.map((c) => [c, c.score + Math.min(6, near(c, liked) * 2) - Math.min(18, near(c, disliked) * 6)]));
  while (out.length < count && left.length) {
    let best = 0, top = -1e9;
    for (let i = 0; i < left.length; i++) {
      const v = base.get(left[i]) - left[i].parts.reduce((a, x) => a + (used.get(x.twin) ?? 0) * 6, 0);
      if (v > top) { top = v; best = i; }
    }
    const [c] = left.splice(best, 1);
    c.parts.forEach((x) => used.set(x.twin, (used.get(x.twin) ?? 0) + 1));
    out.push(c);
  }
  return out;
}

/** A plain sentence about why a combination works, made only from facts. */
export function describe(c) {
  const of = (s) => c.parts.find((x) => x.slot === s), a = of("top") ?? of("whole"), b = of("bottom") ?? of("shoes");
  const m = a && b ? colourMatch(a, b) : 0, names = [a, b].filter(Boolean).map((x) => x.main.name).filter(Boolean);
  const colour = names.length < 2 ? "An easy pairing" : names[0] === names[1] ? `Head-to-toe ${names[0]}` : m >= .7 ? `${cap(names[0])} and ${names[1]} make a clean contrast` : m >= .3 ? `${cap(names[0])} sits easily with ${names[1]}` : `${cap(names[0])} with ${names[1]} is a quieter pairing`;
  const feel = c.formal >= 4 ? "sharp and formal" : c.formal >= 3.2 ? "polished" : c.formal >= 2.4 ? "smart but relaxed" : "laid-back";
  return `${colour}. The overall feel is ${feel}${c.loud === 1 ? ", with one pattern as the focus" : ""}.`;
}
const cap = (s) => s ? s[0].toUpperCase() + s.slice(1) : s;
/** A short name when nobody has written a better one yet. */
export function nameOf(c) {
  const top = c.parts.find((x) => x.slot === "top" || x.slot === "whole"), low = c.parts.find((x) => x.slot === "bottom");
  const say = (x) => `${x.main.name} ${x.busy < 2 ? "" : has(`${x.item.pattern} ${x.item.type}`, "graphic|logo") ? "graphic " : "printed "}${x.noun}`.trim();
  return cap([top, low].filter(Boolean).map(say).join(" with ")).slice(0, 80);
}

// ---------- buying something new ----------
/** What a new piece would add: which clothes it works with, and the outfits it makes possible. */
export function worth(items, piece, min = 74) {
  const it = { ...piece, id: piece.id ?? "new" }, me = read(it);
  if (me.slot === "extra") {
    // An accessory finishes outfits rather than making new ones.
    const base = looks(combine(items, { min: 78 })).filter((c) => finish(c, [it]).length);
    return { combos: base.map((c) => ({ ...c, ids: [...c.ids, it.id], parts: [...c.parts, me], key: keyOf([...c.ids, it.id]) })), goesWith: [...new Set(base.flatMap((c) => c.ids))], accessory: true, me };
  }
  const all = combine([...items, it], { must: it.id, min });
  return { combos: looks(all), goesWith: [...new Set(all.flatMap((c) => c.ids))].filter((x) => x !== it.id), accessory: false, me };
}

/** Clothes already owned that do much the same job. */
export function similar(items, piece, least = .8) {
  const me = read({ ...piece, id: "new" });
  return items.map(read).map((x) => {
    if (x.slot !== me.slot || (me.kind && x.kind !== me.kind)) return null;
    const words = (i) => new Set(`${i.type}`.toLowerCase().replace(/sleeved/g, "sleeve").split(/[^a-z]+/).filter((w) => w.length > 2 && !["the", "long", "with", "sleeve", "short"].includes(w)));
    const a = words(me.item), b = words(x.item), sameType = [...a].some((w) => b.has(w)) ? 1 : 0, sameColour = x.main.name && x.main.name === me.main.name ? 1 : 0;
    const v = sameType * .45 + sameColour * .35 + (Math.abs(x.formal - me.formal) < .5 ? .12 : 0) + (x.busy === me.busy ? .08 : 0);
    return { id: x.id, like: v };
  }).filter((x) => x && x.like >= least).sort((a, b) => b.like - a.like);
}

/** Buy it, consider it or skip it, from the numbers alone. */
export function verdict(items, piece) {
  const w = worth(items, piece), close = similar(items, piece, .43), twins = close.filter((x) => x.like >= .8), all = items.map(read);
  const others = all.filter((x) => !["none", "extra", w.me.slot].includes(x.slot)).length || 1, crowd = all.filter((x) => x.slot === w.me.slot && (!w.me.kind || x.kind === w.me.kind)).length;
  const ten = w.combos.slice(0, 10), quality = ten.length ? ten.reduce((a, c) => a + c.score, 0) / ten.length : 0, within = (v) => Math.max(0, Math.min(1, v));
  const parts = {
    reach: within(w.goesWith.length / others) * within(w.combos.length / 6),        // how much of the wardrobe it works with
    quality: within((quality - 70) / 20),                                           // how good its best outfits are
    fresh: within(1 - twins.length * .5 - (close.length - twins.length) * .12),     // how different it is from what's there
    room: within(1 - (crowd - 2) / 9),                                              // whether that part of the wardrobe is already full
  };
  const total = Math.round(100 * (parts.reach * .28 + parts.quality * .24 + parts.fresh * .3 + parts.room * .18));
  const call = !w.combos.length || twins.length >= 2 || total < 48 ? "skip" : total >= 74 && !twins.length ? "buy" : "consider";
  return { ...w, twins, total, call, crowd, parts };
}

/** 0 to 100: how strongly a missing piece deserves attention. */
export function priority(items, piece) {
  const v = verdict(items, piece);
  return { ...v, priority: v.combos.length ? v.total : 0, level: v.total >= 72 && !v.twins.length ? "High" : v.total >= 55 ? "Medium" : "Low" };
}
