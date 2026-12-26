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
  ["salwar suit|anarkali|palazzo suit|sharara|gharara|churidar suit", "salwar suit"], ["sari blouse|saree blouse|choli", "blouse"], ["sari|saree", "sari"], ["lehenga|ghagra", "lehenga"], ["jeggings", "leggings"],
  ["hoodie|hooded sweatshirt", "hoodie"], ["t-shirt|tee|tshirt", "T-shirt"], ["polo", "polo"], ["henley", "henley"], ["sweatshirt", "sweatshirt"], ["sweater|jumper|pullover|cardigan", "knit"], ["tank", "tank top"], ["blouse", "blouse"],
  ["jeans", "jeans"], ["shorts", "shorts"], ["joggers|jogger|sweatpants|trackpants|track pants", "joggers"], ["cargo|cargos", "cargos"], ["skirt", "skirt"], ["leggings", "leggings"], ["chinos|trousers|slacks|pants", "trousers"],
  ["overshirt", "overshirt"], ["waistcoat|vest|gilet", "waistcoat"], ["puffer", "puffer"], ["suit|tuxedo|blazer", "suit jacket"], ["overcoat|trench|coat|parka", "coat"], ["jacket", "jacket"],
  ["slide|slides|sandals|flip flops|flip-flops|slippers|chappal|chappals", "sandals"], ["sneakers|sneaker|trainers", "sneakers"], ["boots|boot", "boots"], ["loafers|loafer", "loafers"], ["dress shoes|oxford|oxfords|derby|brogues|lace-up", "dress shoes"], ["shirt|button-up|button-down", "shirt"],
];
const nounOf = (i) => { const t = `${i.type ?? ""}`; return (NOUNS.find(([w]) => has(t, w)) ?? NOUNS.find(([w]) => has(`${i.title ?? ""}`, w)))?.[1] ?? (t.trim().toLowerCase() || "piece"); };

/** What sort of garment it is. This decides what it may be worn with; see GOES below. */
function sortOf(x, type, all) {
  const is = (words) => has(type, words), n = x.noun;
  if (x.slot === "top") {
    if (x.ethnic) return has(type, "blouse|choli|crop top") ? "choli" : "kurta";
    if (["hoodie", "sweatshirt"].includes(n) || x.hooded) return "sweat";
    if (is("dress shirt|tuxedo shirt|formal shirt")) return "dress shirt";
    if (n === "polo" || n === "henley" || n === "knit") return n;
    if (is("high-neck|high neck|turtleneck|turtle neck|roll-neck|roll neck|mock neck")) return "high neck";
    if (n === "blouse") return "shirt";
    if (n === "shirt") return x.sleeves === "short" || x.busy === 2 || has(all, "denim|flannel|hawaiian|resort") ? "casual shirt" : "shirt";
    return "tee";
  }
  if (x.slot === "bottom") {
    if (x.lehenga) return "lehenga";
    if (x.ethnic) return "pyjama";
    if (n === "leggings") return "leggings";
    if (["shorts", "joggers", "cargos"].includes(n)) return "sport";
    if (n === "jeans" || x.worn) return "denim";
    if (n === "skirt") return "skirt";
    return has(all, "suit|formal|tailored|tuxedo|dress trousers|dress pants") ? "tailored" : "trousers";
  }
  if (x.slot === "layer") {
    if (x.ethnic) return "nehru";
    if (is("cardigan|shrug")) return "cardigan";
    if (has(all, "tuxedo|dinner jacket|shawl lapel|shawl-lapel|satin lapel")) return x.vest ? "waistcoat" : "tuxedo";
    if (x.vest) return is("gilet|puffer|padded|quilted|fleece|down") ? "sporty" : "waistcoat";
    if (is("blazer|sport coat|sports coat")) return "blazer";
    if (is("suit")) return "suit";
    if (x.hooded || is("puffer|padded|parka|windbreaker|windcheater|track|fleece|anorak")) return "sporty";
    if (n === "coat") return "coat";
    return n === "overshirt" || is("shacket") ? "overshirt" : "jacket";
  }
  if (x.slot === "shoes") {
    if (x.ethnic) return "ethnic shoes";
    if (is("slide|slides|mules") && x.ornate) return "sandals";          // dressy slip-ons, not pool slides
    if (is("slide|slides|flip flops|flip-flops|slippers|crocs")) return "slides";
    if (n === "sandals") return "sandals";
    if (n === "sneakers" || is("running|sports|canvas")) return "sneakers";
    if (n === "dress shoes") return "dress shoes";
    if (n === "loafers" || is("monk|moccasin|moccasins|low-heeled|low heeled")) return "loafers";
    if (n === "boots") return is("chelsea|dress") ? "dress boots" : "boots";
    return is("heels|heeled|pumps|stiletto|stilettos") ? "heels" : "flats";
  }
  return x.slot !== "whole" ? "" : x.ethnic ? is("sari|saree") ? "sari" : "ethnic set" : is("jumpsuit|dungarees|dungaree|romper|playsuit") ? "jumpsuit" : "dress";
}
/** Reads one catalogue item (or a product being considered) into plain facts the rules can use.
    `inSet` means it was photographed as part of an ethnic outfit, so plain "trousers" are really its pyjama. */
export function read(i, inSet = false) {
  const type = `${i.type ?? ""} ${i.title ?? ""}`, all = `${type} ${i.pattern ?? ""} ${i.fabric ?? ""} ${(i.tags ?? []).join(" ")}`;
  const cols = coloursIn(i.colour).length ? coloursIn(i.colour) : coloursIn(i.title);
  let slot = { "Shirts and Tops": "top", Bottoms: "bottom", Jackets: "layer", Shoes: "shoes", Accessories: "extra", Other: "none", "Ethnic Wear": "top" }[i.category] ?? "none";
  const ethnic = i.category === "Ethnic Wear" || has(type, "kurta|kurti|sherwani|saree|sari|lehenga|salwar|churidar|dhoti|nehru|bandhgala|anarkali|kameez|dupatta|jutti|juttis|mojari|kolhapuri|kolhapuris|ethnic|patiala|palazzo suit");
  if (i.category === "Ethnic Wear") {
    if (has(type, "blouse|choli")) slot = "top";
    else if (has(type, "skirt|ghagra")) slot = "bottom";
    else if (has(type, "saree|sari|lehenga|anarkali|gown|suit|suits|co-ord|kurta set|kurta pyjama|kurta pajama|sharara set|gharara set|dress")) slot = "whole";
    else if (has(type, "churidar|salwar|pyjama|pyjamas|pajama|pajamas|dhoti|patiala|palazzo|palazzos|sharara|pants|trousers|leggings")) slot = "bottom";
    else if (has(type, "nehru|waistcoat|bandi|jacket|shrug")) slot = "layer";
    else if (has(type, "jutti|juttis|mojari|mojaris|kolhapuri|kolhapuris|shoes|sandals|chappal|chappals")) slot = "shoes";
    else if (has(type, "dupatta|stole|turban|pagri|safa|jewellery|necklace|earrings|bangles|tikka")) slot = "extra";
  } else if (i.category === "Other" && has(type, "dress|gown|jumpsuit|dungarees|dungaree|romper|playsuit|co-ord|coord")) slot = "whole";
  const pyjama = slot === "bottom" && (ethnic || has(type, "pyjama|pyjamas|pajama|pajamas") || (inSet === true && nounOf(i) === "trousers"));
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

  const shiny = has(`${all} ${i.colour}`, "embellished|embroidered|metallic|beaded|jewelled|studded|sequin");
  if (slot === "shoes" && shiny) formal = Math.max(formal, 3.6);

  const plain = !i.pattern || has(i.pattern, "plain|solid|none|unpatterned") || i.pattern === "Plain";
  const loud = !plain && has(all, "graphic|floral|print|printed|animal|leopard|camo|camouflage|tie-dye|abstract|geometric|paisley|embroidered|colour-block|color-block|logo|patchwork|tropical");
  const kind = slot !== "extra" ? null
    : has(type, "belt") ? "belt" : has(type, "smartwatch|watch|wristwatch") ? "watch" : has(type, "bow tie|tie|necktie") ? "tie" : has(type, "sunglasses") ? "sunglasses" : has(type, "glasses|eyeglasses|spectacles") ? "glasses"
    : has(type, "bag|backpack|tote|clutch|purse|handbag|sling") ? "bag" : has(type, "necklace|chain|ring|bracelet|earrings|jewellery|bangles|pendant") ? "jewellery" : has(type, "cap|hat|beanie") ? "hat" : has(type, "scarf|stole|dupatta|muffler") ? "scarf" : "other";
  // Two pieces with the same `twin` look the same when worn: the same plain white tee photographed four times is one tee.
  const noun = pyjama && nounOf(i) === "trousers" ? "pyjama" : nounOf(i), sleeves = has(type, "sleeveless|tank") ? "none" : has(type, "short-sleeve|short-sleeved|short sleeve|half-sleeve") || noun === "T-shirt" ? "short" : "";
  const twin = !cols.length ? `${i.id}` : [slot, noun, sleeves, cols.map((c) => c.name).join("+"), plain ? "" : `${i.pattern}`.toLowerCase(), loud ? `${i.title}`.toLowerCase() : ""].join("/");
  // How it is cut. Length and width decide a lot of what women's clothes are worn with.
  const cutBy = `${type} ${(i.tags ?? []).join(" ")}`, hem = slot === "whole" || noun === "skirt";
  const brief = has(cutBy, "mini|skater|tennis|knee length|knee-length|above knee|short dress|short skirt") || (has(type, "denim skirt|shirt dress|t-shirt dress") && !has(cutBy, "maxi|midi|long skirt|long dress"));
  const x = {
    lehenga: ethnic && slot === "bottom" && has(type, "skirt|lehenga|ghagra"), brief, long: hem && !brief, gown: has(type, "gown"), ornate: has(`${all} ${i.colour}`, "ornate|embellished|kundan|temple|traditional|beaded|jhumka|jhumkas|polki|meenakari|studded|stone|oxidised|oxidized|sequin|embroidered"),
    narrow: has(cutBy, "skinny|slim|slim-fit|slim fit|narrow|tapered|pencil|jeggings"), wide: has(cutBy, "wide|wide-leg|flared|flare|palazzo|palazzos|baggy|loose|culottes"), straight: has(cutBy, "straight|straight-leg|bootcut|mom|boyfriend|relaxed"),
    loose: has(cutBy, "oversized|loose|loose-fit|boxy|baggy|slouchy"), kurti: has(cutBy, "kurti|short kurta|tunic") && !has(cutBy, "longline|long kurti|long kurta|ankle length|calf length"),
    gym: has(cutBy, "running|sports|sport|training|trainers|gym|athletic|chunky|basketball|walking"), jean: has(all, "denim|jean|jeans"), leather: has(all, "leather|faux leather|suede"), waist: has(cutBy, "waist|waisted|fitted|wrap|belted|smocked|flared|bodycon|peplum"),
    id: i.id, item: i, noun, sleeves, twin, slot, ethnic: ethnic || pyjama, formal, cols, main: cols[0] ?? { name: "", hue: null, light: 50 }, busy: plain ? 0 : loud ? 2 : 1, kind,
    warm: has(all, "puffer|down|wool|woollen|parka|overcoat|fleece|thermal|quilted|sherpa") ? 3 : has(all, "hoodie|hooded|sweater|jumper|sweatshirt|jacket|blazer|leather|corduroy|flannel|knit") ? 2 : has(all, "shorts|sleeveless|short-sleeve|short-sleeved|linen|tank|slides|sandals|half-sleeve") ? 0 : 1,
    sleeveless: has(type, "sleeveless|tank|waistcoat"), vest: i._vest === true, hooded: has(type, "hoodie|hooded"), open: has(type, "slide|slides|sandals|flip flops|flip-flops|slippers"), short: has(type, "shorts"),
    suit: has(type, "suit|tuxedo"), season: i.season ?? [], occasion: i.occasion ?? [], festive: ethnic || has(all, "festive|embroidered|silk|sequin|velvet"),
    worn: has(all, "distressed|ripped"), embroidered: has(all, "embroidered|embroidery|sequin|brocade|zari"),
  };
  return { ...x, sort: sortOf(x, type, all) };
}
/** Reads a whole wardrobe. Seeing the clothes together shows which trousers belong to a kurta set, and which waistcoat to a suit. */
export function readAll(items) {
  const sets = new Set(items.filter((i) => i.photo_id && read(i).ethnic && ["top", "layer"].includes(read(i).slot)).map((i) => i.photo_id));
  const all = items.map((i) => read(i, sets.has(i.photo_id)));
  for (const x of all) if (x.sort === "waistcoat" && x.item.photo_id) x.jacket = all.find((y) => ["suit", "tuxedo"].includes(y.sort) && y.item.photo_id === x.item.photo_id)?.id;
  // Anyone who owns these dresses by women's rules. It's read from the clothes, so it works whatever a profile says.
  const her = items.some((i) => ["Bottoms", "Other", "Ethnic Wear", "Shirts and Tops"].includes(i.category) && has(`${i.type} ${i.title}`, "skirt|dress|kurti|kameez|tunic|sari|saree|lehenga|blouse|choli|salwar|anarkali|jumpsuit|leggings|crop top|camisole|gown") && !has(`${i.type} ${i.title}`, "dress shirt|dress trousers|dress pants"));
  const near = (x, ok) => x.item.photo_id ? all.find((y) => y !== x && y.item.photo_id === x.item.photo_id && ok(y)) : undefined;
  for (const x of all) {
    x.her = her;
    // A lehenga photographed with its blouse is a skirt that needs that blouse. On its own it's taken as the full set.
    if (x.sort === "ethnic set" && x.noun === "lehenga" && near(x, (y) => y.slot === "top" && y.ethnic)) Object.assign(x, { slot: "bottom", sort: "lehenga", lehenga: true });
    // Women wear the same plain trousers with a kurta one day and a shirt the next.
    if (her && x.sort === "pyjama" && x.item.category === "Bottoms" && !x.embroidered && !has(x.item.type ?? "", "pyjama|pajama|churidar|salwar|palazzo|patiala")) Object.assign(x, { ethnic: false, sort: sortOf({ ...x, ethnic: false }, `${x.item.type} ${x.item.title}`, `${x.item.type} ${x.item.title}`) });
    // "Top" covers a lot of women's wear that is dressier than a T-shirt.
    if (her && x.sort === "tee" && x.noun !== "T-shirt" && x.noun !== "tank top") x.sort = "top";
  }
  for (const x of all) if (["sari", "lehenga"].includes(x.sort)) {
    const y = near(x, (q) => q.sort === "choli") ?? (x.sort === "lehenga" ? near(x, (q) => q.sort === "kurta") : undefined);
    if (y) { x.mate = y.id; y.mate = x.id; }
  }
  // Someone with a kurta but no pyjama may wear it with ordinary trousers.
  if (!all.some((x) => x.sort === "pyjama")) for (const x of all) if (x.sort === "kurta") x.alone = true;
  return all;
}

// ---------- how well two pieces go together ----------
/** -1 clashes, 0 fine, 1 lovely. */
export function colourMatch(a, b) {
  if (a.ethnic && b.ethnic && a.item?.photo_id && a.item.photo_id === b.item?.photo_id) return .7;      // made as one set
  // Blue jeans and gold shoes go with everything, so they count as neutrals.
  const as = (p) => (p.sort === "denim" && ["blue", "light blue"].includes(p.main.name)) || (p.slot === "shoes" && p.main.name === "gold") ? { ...p.main, hue: null } : p.main, x = as(a), y = as(b);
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
  if (turn < 45) return gap > 20 ? .3 : -.3;                                            // red with rust: close, but not a match
  if (turn > 150) return Math.min(x.light, y.light) < 40 || Math.max(x.light, y.light) > 70 ? .35 : -.3;
  return Math.min(x.light, y.light) < 38 || Math.max(x.light, y.light) > 72 ? -.1 : -.6;
}

// ---------- what may be worn with what ----------
// These are lists of what IS allowed. Anything not listed is never suggested, however well the colours match.
const GOES = {
  // jackets: the tops, bottoms and shoes each may be worn with
  tuxedo: { top: ["dress shirt", "shirt"], bottom: ["tailored"], whole: [], shoes: ["dress shoes", "loafers", "dress boots", "heels"] },
  suit: { top: ["dress shirt", "shirt", "high neck"], bottom: ["tailored"], whole: [], shoes: ["dress shoes", "loafers", "dress boots", "heels"] },
  waistcoat: { top: ["dress shirt", "shirt"], bottom: ["tailored"], whole: [], shoes: ["dress shoes", "loafers", "dress boots", "heels"] },
  blazer: { top: ["dress shirt", "shirt", "high neck", "knit"], bottom: ["tailored", "trousers", "denim", "skirt"], whole: ["dress", "jumpsuit"], shoes: ["dress shoes", "loafers", "dress boots", "boots", "heels", "flats"] },
  nehru: { top: ["kurta", "dress shirt", "shirt"], bottom: ["pyjama", "tailored"], whole: ["ethnic set"], shoes: ["ethnic shoes", "loafers", "sandals", "dress shoes", "heels"] },
  coat: { top: ["dress shirt", "shirt", "high neck", "knit", "polo", "henley", "tee", "casual shirt"], bottom: ["tailored", "trousers", "denim", "skirt", "leggings"], whole: ["dress", "jumpsuit"], shoes: ["dress shoes", "loafers", "dress boots", "boots", "heels", "flats", "sneakers"] },
  jacket: { top: ["tee", "sweat", "polo", "henley", "high neck", "knit", "casual shirt", "shirt"], bottom: ["denim", "trousers", "skirt", "sport", "leggings"], whole: ["dress", "jumpsuit"], shoes: ["sneakers", "boots", "dress boots", "loafers", "heels", "flats"] },
  overshirt: { top: ["tee", "sweat", "henley", "high neck"], bottom: ["denim", "trousers", "sport", "leggings"], whole: [], shoes: ["sneakers", "boots", "dress boots", "loafers", "flats"] },
  sporty: { top: ["tee", "sweat", "polo", "henley", "high neck", "knit", "casual shirt", "shirt"], bottom: ["denim", "trousers", "sport", "leggings"], whole: [], shoes: ["sneakers", "boots"] },
  cardigan: { top: ["tee", "high neck", "casual shirt", "shirt", "dress shirt", "polo", "henley"], bottom: ["tailored", "trousers", "denim", "skirt", "leggings"], whole: ["dress", "jumpsuit"], shoes: ["sneakers", "loafers", "dress shoes", "dress boots", "boots", "sandals", "heels", "flats"] },
  // bottoms: the tops and shoes each may be worn with
  pyjama: { top: ["kurta"], shoes: ["ethnic shoes", "loafers", "sandals", "heels", "flats"] },
  tailored: { top: ["dress shirt", "shirt", "high neck", "knit"], shoes: ["dress shoes", "loafers", "dress boots", "heels", "flats"] },
  trousers: { top: ["tee", "sweat", "polo", "henley", "high neck", "knit", "casual shirt", "shirt", "dress shirt", "kurta"], shoes: ["sneakers", "loafers", "dress shoes", "dress boots", "boots", "sandals", "heels", "flats", "ethnic shoes"] },
  denim: { top: ["tee", "sweat", "polo", "henley", "high neck", "knit", "casual shirt", "shirt", "kurta"], shoes: ["sneakers", "loafers", "dress boots", "boots", "sandals", "slides", "heels", "flats", "ethnic shoes"] },
  sport: { top: ["tee", "sweat", "polo", "henley", "casual shirt"], shoes: ["sneakers", "slides", "sandals"] },
  leggings: { top: ["tee", "sweat", "knit", "shirt", "casual shirt", "kurta"], shoes: ["sneakers", "boots", "dress boots", "slides", "sandals", "heels", "flats", "ethnic shoes"] },
  lehenga: { top: ["choli", "kurta"], shoes: ["ethnic shoes", "sandals", "heels", "flats"] },
  skirt: { top: ["tee", "high neck", "knit", "casual shirt", "shirt"], shoes: ["sneakers", "loafers", "boots", "dress boots", "sandals", "heels", "flats"] },
  // tops: the shoes each may be worn with
  kurta: { shoes: ["ethnic shoes", "loafers", "sandals", "heels", "flats"] },
  tee: { shoes: ["sneakers", "slides", "boots", "dress boots", "sandals", "heels", "flats"] },
  sweat: { shoes: ["sneakers", "slides", "boots"] },
  polo: { shoes: ["sneakers", "loafers", "boots", "dress boots", "slides", "sandals", "heels", "flats"] },
  henley: { shoes: ["sneakers", "loafers", "boots", "dress boots", "sandals", "flats"] },
  "casual shirt": { shoes: ["sneakers", "loafers", "boots", "dress boots", "slides", "sandals", "heels", "flats"] },
  "dress shirt": { shoes: ["dress shoes", "loafers", "dress boots", "heels", "flats"] },
  shirt: { shoes: ["sneakers", "dress shoes", "loafers", "boots", "dress boots", "sandals", "heels", "flats"] },
  "ethnic set": { shoes: ["ethnic shoes", "loafers", "sandals", "heels", "flats"] },
  choli: { bottom: ["lehenga"], whole: ["sari"], shoes: ["ethnic shoes", "sandals", "heels", "flats"] },
  sari: { shoes: ["ethnic shoes", "sandals", "heels", "flats"] },
  jumpsuit: { shoes: ["sneakers", "loafers", "boots", "dress boots", "sandals", "heels", "flats"] },
  dress: { shoes: ["sneakers", "loafers", "boots", "dress boots", "sandals", "heels", "flats"] },
};
// A woman's "top" goes wherever a T-shirt does, and with tailoring too.
for (const g of Object.values(GOES)) if (g.top?.includes("tee")) g.top.push("top");
for (const k of ["tailored", "blazer", "suit"]) GOES[k].top.push("top");
GOES.top = { shoes: ["sneakers", "slides", "boots", "dress boots", "loafers", "sandals", "heels", "flats"] };
const NEUTRAL = ["black", "white", "beige", "gold", "grey", "tan"];
const NAMES = { choli: "sari or lehenga blouse", whole: "dress", sweat: "hoodie or sweatshirt", tee: "T-shirt", sport: "shorts or joggers", tailored: "formal trousers", denim: "jeans", pyjama: "kurta pyjama", nehru: "Nehru jacket", sporty: "sporty jacket", suit: "suit jacket" };
const say = (x) => NAMES[x.sort] ?? x.sort;
/** Why two pieces can't be worn together, or null. */
function pairClash(a, b) {
  for (const [x, y] of [[a, b], [b, a]]) {
    const list = GOES[x.sort]?.[y.slot];
    if (list && !list.includes(y.sort)) return `puts a ${say(x)} with a ${say(y)}`;
  }
  // Each photo was read with the occasions a piece suits. Office wear and weekend wear that share none don't mix.
  if (a.occasion.length && b.occasion.length && !a.occasion.some((o) => b.occasion.includes(o))) return "mixes pieces for different occasions";
  return null;
}
/** How many patterns an outfit shows. An embroidered set is one pattern, and festive shoes are meant to shine with it. */
function prints(p, least) {
  const all = p.filter((x) => x.busy >= least && !(x.slot === "shoes" && p.some((y) => y.ethnic && y !== x))), sets = new Set(all.map((x) => (x.ethnic && x.item.photo_id) || x.id));
  return sets.size;
}
/** The pairings women don't wear. Length and cut matter here as much as the kind of garment. */
function herClash({ top, whole, bottom, shoes, layers }) {
  const together = (a, b) => Boolean(a.item.photo_id) && a.item.photo_id === b.item.photo_id;
  if (whole && top && !(whole.sort === "sari" && top.sort === "choli") && whole.sort !== "jumpsuit") return "wears a top with a full-length outfit";
  if (whole && bottom && !(whole.sort === "ethnic set" && ["pyjama", "leggings"].includes(bottom.sort))) return "wears a bottom with a full-length outfit";
  if (top?.sort === "choli" && (whole ?? bottom) && (top.mate || (whole ?? bottom).mate) && top.mate !== (whole ?? bottom).id) return "splits a sari or lehenga from its blouse";
  if (bottom?.sort === "lehenga" && top?.sort === "kurta" && top.mate !== bottom.id) return "wears a lehenga skirt with a kurta";

  // Skirts and dresses
  if (bottom?.sort === "skirt") {
    if (layers.some((l) => l.sort === "jacket" && !l.leather)) return "wears a skirt with a denim or casual jacket";
    if (bottom.long && shoes?.sort === "sneakers") return "wears sneakers with a long skirt";
    if (bottom.long && top?.loose) return "wears a loose top over a long skirt, which hides the waist";
    if (shoes?.gym) return "wears sports shoes with a skirt";
  }
  if (whole?.sort === "dress") {
    if (whole.long && shoes?.sort === "sneakers") return "wears sneakers with a long dress";
    if (shoes?.gym) return "wears sports shoes with a dress";
    if (whole.gown && layers.some((l) => l.sort !== "coat")) return "wears a casual layer over a gown";
  }
  // Leggings aren't trousers: they need a kurta or something long and loose, or to be sportswear.
  if (bottom?.sort === "leggings" && top && top.sort !== "kurta") {
    if (!top.loose && !["sweat", "knit"].includes(top.sort) && (shoes && shoes.sort !== "sneakers" || top.sort === "shirt")) return "wears leggings with a short, dressy top";
    if (["heels", "sandals", "ethnic shoes"].includes(shoes?.sort)) return "wears dressy shoes with leggings";
  }
  // Kurtis, kurtas and kameez
  if (top?.sort === "kurta" && top.her) {
    if (bottom?.sort === "denim") {
      if (bottom.narrow || !(bottom.wide || bottom.straight)) return "wears narrow jeans under a kurti";
      if (!top.kurti || top.embroidered || bottom.worn) return "wears jeans under a long or festive kurta";
    }
    if (bottom && !together(top, bottom) && bottom.sort !== "denim") {
      if (bottom.embroidered && bottom.ethnic) return "takes embroidered trousers from another set";
      if (!NEUTRAL.includes(bottom.main.name) && bottom.main.name !== top.main.name && (top.embroidered || top.busy || bottom.ethnic)) return "mixes two different kurta sets";
    }
    if (bottom?.sort === "tailored" && top.embroidered) return "wears a festive kurta with office trousers";
    if (["loafers", "dress shoes", "sneakers"].includes(shoes?.sort)) return "wears closed western shoes with a kurta";
    if (layers.some((l) => l.sort !== "nehru")) return "wears a western jacket over a kurta";
  }
  if (whole?.ethnic && whole.sort !== "dress" && whole.item && ["sari", "salwar suit", "lehenga"].includes(whole.noun) && shoes?.sort === "loafers") return "wears closed western shoes with ethnic wear";
  return null;
}
/** Whether a set of pieces covers someone: a top and bottom, or one full-length piece. */
export const covers = (pieces) => pieces.some((x) => x.slot === "whole") || (pieces.some((x) => x.slot === "top") && pieces.some((x) => x.slot === "bottom"));
/** Why a set of pieces (from readAll) can't be worn together, or null. */
export function clash(pieces) {
  const p = pieces.filter((x) => !["extra", "none"].includes(x.slot)), all = (s) => p.filter((x) => x.slot === s);
  const top = all("top")[0] ?? all("whole")[0], bottom = all("bottom")[0], shoes = all("shoes")[0], layers = all("layer"), inner = all("top");
  if (layers.length > 1 && !(layers.length === 2 && layers.some((x) => x.sort === "waistcoat") && layers.some((x) => ["suit", "tuxedo"].includes(x.sort)))) return "wears two jackets";
  // Two tops only work as an open shirt over a T-shirt.
  if (inner.length > 1 && !(inner.length === 2 && inner.some((x) => x.sort === "tee") && inner.some((x) => ["shirt", "casual shirt"].includes(x.sort)) && !layers.length)) return "wears two tops";
  for (let a = 0; a < p.length; a++) for (let b = a + 1; b < p.length; b++) {
    const why = p[a].slot === p[b].slot ? null : pairClash(p[a], p[b]);
    if (why) return why;
  }
  for (const layer of layers) {
    const tailoring = ["suit", "tuxedo", "waistcoat"].includes(layer.sort);
    if (["suit", "tuxedo"].includes(layer.sort) && bottom && bottom.main.name !== layer.main.name) return "wears a suit jacket and trousers that don't match";
    if (layer.sort === "tuxedo" && top && (top.busy || !["white", "black"].includes(top.main.name))) return "wears a tuxedo without a plain white or black shirt";
    if ((tailoring || layer.sort === "blazer") && top?.busy === 2) return "wears tailoring over a printed top";
    if (layer.sort === "waistcoat" && layer.jacket && !layers.some((x) => x.id === layer.jacket)) return "splits a three-piece suit";
    if (layer.sort === "blazer" && bottom?.worn) return "wears a blazer with ripped jeans";
    if (layer.sort === "nehru" && layer.embroidered && top && !top.ethnic) return "wears an embroidered jacket without a kurta";
    if (layer.warm === 3 && (bottom?.short || shoes?.open)) return "wears a winter coat with summer pieces";
    if (layer.hooded && top?.hooded) return "wears two hoods";
    if (top?.sleeveless && (top.hooded || tailoring)) return "wears a sleeveless top under a jacket";
    if (layer.sort === "jacket" && bottom?.short) return "wears a jacket with shorts";
  }
  const why = herClash({ top: inner[0], whole: all("whole")[0], bottom, shoes, layers });
  if (why) return why;
  if (top?.sort === "kurta" && bottom && !top.her && bottom.sort !== "pyjama") {
    // A festive kurta stays with its own pyjama; only an everyday one goes with jeans.
    const spare = top.alone && bottom.sort === "trousers";
    if (bottom.worn || (!spare && (top.embroidered || (top.occasion.length && !top.occasion.includes("Casual"))))) return "wears a festive kurta without its pyjama";
    if (layers.length) return "wears a Nehru jacket and kurta without a pyjama";
  }
  if (shoes?.sort === "ethnic shoes" && top && !top.ethnic) return "wears ethnic shoes with western clothes";
  if (top?.sort === "sweat" && bottom?.sort === "trousers" && bottom.occasion.includes("Office")) return "wears a hoodie with office trousers";
  if (bottom?.worn && shoes && ["dress shoes", "loafers"].includes(shoes.sort)) return "wears formal shoes with ripped jeans";
  if (shoes?.sort === "dress shoes" && bottom?.sort === "trousers" && !["shirt", "dress shirt", "high neck", "knit"].includes(top?.sort)) return "wears formal shoes with a casual top";
  if (prints(p, 2) > 1) return "has two loud patterns";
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

/** An outfit is only called right for an occasion if every piece in it is. */
export const fits = (main, o) => ["Date", "Travel"].includes(o) || main.every((x) => !x.occasion.length || x.occasion.includes(o));
/** Jackets that change what an outfit is, rather than just adding warmth. */
const DRESSY = ["tuxedo", "suit", "blazer", "waistcoat", "nehru"];
/** A small nudge towards shapes people with this build often like. It only ever adds, and never rules anything out. */
function flatter(p, build) {
  const any = (f) => p.some(f);
  if (["Curvy", "Plus size"].includes(build)) return (any((x) => x.waist && x.slot !== "shoes") ? 3 : 0) + (any((x) => x.slot === "bottom" && (x.straight || x.wide)) ? 2 : 0);
  if (build === "Slim") return (any((x) => x.slot === "layer") ? 2 : 0) + (any((x) => x.wide || x.busy) ? 2 : 0);
  if (["Broad", "Athletic"].includes(build)) return any((x) => x.slot === "bottom" && (x.wide || x.straight)) ? 3 : 0;
  return 0;
}
/** Scores a set of pieces out of 100 and says why. */
export function score(p, build = "") {
  const main = p.filter((x) => x.slot !== "extra"), top = p.find((x) => x.slot === "top" || x.slot === "whole") ?? p[0], of = (s) => p.find((x) => x.slot === s);
  const pairs = [["top", "bottom", 1.5], ["layer", "top", 1.2], ["layer", "bottom", 1], ["bottom", "shoes", .8], ["whole", "shoes", 1.2], ["whole", "layer", 1.2], ["top", "shoes", .3], ["layer", "shoes", .3]];
  let sum = 0, weight = 0, worst = 1;
  for (const [a, b, w] of pairs) if (of(a) && of(b)) { const m = colourMatch(of(a), of(b)); sum += m * w; weight += w; if (w >= 1) worst = Math.min(worst, m); }
  const colour = weight ? sum / weight : .4, forms = main.map((x) => x.formal), formal = forms.reduce((a, b) => a + b, 0) / forms.length;
  const spread = Math.max(...forms) - Math.min(...forms), bright = main.filter((x) => x.main.hue !== null).map((x) => x.main.name), many = new Set(bright).size;
  const loud = prints(main, 1), warm = main.map((x) => x.warm);
  let s = 66 + colour * 20 + Math.min(0, worst) * 14 + (1.1 - spread) * 7 - Math.max(0, many - 2) * 8 - Math.max(0, loud - 1) * 9;
  if (loud === 1) s += 2;
  const shared = SEASONS.filter((x) => main.every((q) => !q.season.length || q.season.includes(x)));
  if (!shared.length) s -= 7;
  if (Math.max(...warm) === 3 && Math.min(...warm) === 0) s -= 8;
  if (of("layer")?.suit && of("bottom")) s += of("bottom").suit && of("bottom").main.name === of("layer").main.name ? 10 : of("bottom").formal < 2.5 ? -4 : 0;
  // A suit, or a kurta with its jacket and pyjama, that was photographed together is known to work.
  const dressy = p.find((x) => DRESSY.includes(x.sort)), set = dressy?.item.photo_id && of("bottom")?.item.photo_id === dressy.item.photo_id;
  if (set) s += 12;
  // Clothes someone wore together in their own photo are a pairing they already chose.
  else if (of("top") && of("bottom") && of("top").item.photo_id && of("top").item.photo_id === of("bottom").item.photo_id) s += of("top").ethnic ? 18 : 8;
  if (of("whole")?.ethnic && of("top")) s += 6;
  if (of("top")?.her) {
    if (of("top").loose && of("bottom")?.wide && !of("top").ethnic) s -= 14;                       // loose on loose has no shape
    if (of("bottom")?.sort === "skirt" && (of("top").sort === "top" || of("top").waist)) s += 3;     // a neat top is what a skirt wants
  }
  if (of("layer")?.jean && of("bottom")?.sort === "denim") s -= 8;
  s += flatter(p, build);
  const suits = occasions(main, formal, top), best = OCCASIONS.filter((o) => suits[o] >= .55 && fits(main, o)).sort((a, b) => suits[b] - suits[a]).slice(0, 3);
  return {
    score: Math.max(5, Math.min(98, Math.round(s))), formal, colour, spread, loud, season: shared.length ? shared : [], suits,
    occasions: best.length ? best : [(OCCASIONS.filter((o) => fits(main, o))).reduce((a, b) => suits[b] > suits[a] ? b : a)],
  };
}

/** How many different pieces of each kind someone needs before outfits are worth making. Change the numbers here.
    Jackets (layer) are left out on purpose: they are optional. */
export const LEAST = { top: 4, bottom: 4, shoes: 4 };
/** What someone has towards that. Pieces that look the same count once, however often they were photographed. */
export function stock(items, least = LEAST) {
  const root = (i) => items.find((x) => x.id === i.duplicate_of) ?? i;
  const known = new Map(readAll(items).map((x) => [x.id, x]));
  const all = items.filter((i) => !i.waiting).map((i) => ({ ...known.get(root(i).id), title: root(i).title }));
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
export function combine(items, { must = null, min = GOOD, build = "" } = {}) {
  const all = readAll(items), by = (s) => all.filter((x) => x.slot === s), shoes = by("shoes"), out = [], seen = new Set();
  // A waistcoat that came with a suit is only worn with that suit, as a three-piece.
  const layers = by("layer").filter((x) => !x.jacket).map((x) => [x, ...by("layer").filter((v) => v.jacket === x.id).slice(0, 1)]);
  const need = must && all.find((x) => x.id === must);
  if (must && (!need || need.slot === "none")) return [];
  if (need?.slot === "extra") return [];
  const keep = (list, slot) => need?.slot === slot ? [need] : list;
  const bases = [
    ...keep(by("top"), "top").flatMap((t) => need?.slot === "whole" ? [] : keep(by("bottom"), "bottom").map((b) => [t, b])),
    // A sari is worn with the blouse it was photographed with.
    ...(need?.slot === "bottom" ? [] : keep(by("whole"), "whole").filter((w) => need?.slot !== "top" || w.mate === need.id).map((w) => [w, ...all.filter((x) => x.id === w.mate)])),
  ];
  for (const base of bases) {
    if (clash(base)) continue;
    for (const s of shoes.length ? keep(shoes, "shoes") : [null]) {
      const worn = s ? [...base, s] : base;
      if (clash(worn)) continue;
      for (const l of need?.slot === "layer" ? layers.filter((g) => g.some((x) => x.id === need.id)) : [[], ...layers]) {
        const p = [...worn, ...l];
        if (l.length && clash(p)) continue;
        const r = score(p, build);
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

/** What makes two outfits the same to the eye: the same top with the same bottom. Other shoes or a casual jacket don't make it new; a suit does. */
export const lookOf = (parts) => parts.filter((x) => ["top", "bottom", "whole"].includes(x.slot) || DRESSY.includes(x.sort)).map((x) => DRESSY.includes(x.sort) ? x.sort : x.twin).sort().join(" & ");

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

/** Kinds of accessory someone can ask us to leave out, and the words that give each away. */
const KINDS = {
  "Bangles and bracelets": "bangle|bangles|bracelet|bracelets|kada|kadas|kara", Rings: "ring|rings", Necklaces: "necklace|necklaces|chain|chains|pendant|pendants|choker|mangalsutra",
  Earrings: "earring|earrings|jhumka|jhumkas|ear studs|hoops", Watches: "watch|watches|wristwatch|smartwatch", Belts: "belt|belts", "Scarves and stoles": "scarf|scarves|stole|stoles|dupatta|muffler|shawl",
  "Caps and hats": "cap|caps|hat|hats|beanie|turban|pagri|safa", Sunglasses: "sunglasses|glasses|eyeglasses|spectacles|goggles", Bags: "bag|bags|handbag|backpack|tote|clutch|purse|sling", Ties: "tie|ties|bow tie|necktie",
};
export const ACCESSORIES = Object.keys(KINDS);
export const STYLES = [...OCCASIONS, "Ethnic"];
/** Which of those kinds a piece is, or "". Its type is trusted before its title. */
export const accessoryKind = (i) => read(i).slot !== "extra" ? "" : [i.type, i.title].map((t) => ACCESSORIES.find((k) => has(t ?? "", KINDS[k]))).find(Boolean) ?? "";
/** The styles an outfit counts as, from its labels and its clothes. */
export function stylesOf(items, said = []) {
  const text = said.join(" "), means = { Casual: "casual|everyday|weekend", Office: "office|work|meeting|business", Date: "date", Party: "party|evening|cocktail", Festive: "festive|festival|wedding|diwali|eid|puja", Travel: "travel|trip" };
  return [...OCCASIONS.filter((o) => has(text, means[o])), ...(items.some((i) => { const x = read(i); return x.ethnic && x.slot !== "extra"; }) ? ["Ethnic"] : [])];
}
/** Whether someone has asked for this accessory to be left out of outfits in these styles. */
export function unwanted(i, styles, avoid) {
  if (!avoid?.length || read(i).slot !== "extra") return false;
  const kind = accessoryKind(i), text = `${i.type} ${i.title} ${(i.tags ?? []).join(" ")}`.toLowerCase();
  return avoid.some((a) => (KINDS[a.what] ? a.what === kind : text.includes(a.what.toLowerCase().replace(/s$/, ""))) && (!a.styles?.length || a.styles.some((s) => styles.includes(s))));
}
/** A steady "random" number from 0 to 1, so the same outfit always gets the same finishing touches. */
const chance = (text) => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
/** How well an accessory suits an outfit. 0 means it doesn't belong there. `x` and `parts` are from readAll. */
export function suitsExtra(x, parts) {
  const main = parts.filter((q) => q.slot !== "extra"), of = (s) => main.find((q) => q.slot === s), formal = main.reduce((a, q) => a + q.formal, 0) / (main.length || 1);
  const ethnic = main.some((q) => q.ethnic && ["top", "whole", "bottom"].includes(q.slot)), her = main.some((q) => q.her), rich = main.some((q) => q.embroidered || q.ornate || ["sari", "lehenga"].includes(q.sort));
  const words = `${x.item.type} ${x.item.title}`, kind = accessoryKind(x.item), own = x.item.photo_id && main.some((q) => q.item.photo_id === x.item.photo_id) ? .8 : 0;
  if (main.some((q) => q.occasion.length && x.occasion.length && !q.occasion.some((o) => x.occasion.includes(o)))) return 0;
  if (x.kind === "belt") return of("whole") || of("top")?.loose || ethnic || formal < 2.4 ? 0 : 2 + (x.main.name === of("shoes")?.main.name ? 1.5 : 0);
  if (x.kind === "watch") return (formal >= 3.8 && has(words, "smartwatch")) || (her && rich) ? 0 : 2.2 - Math.abs(x.formal - formal) * .6;
  if (x.kind === "tie") return main.some((q) => (has(words, "bow") ? ["tuxedo"] : ["suit", "blazer"]).includes(q.sort)) && !ethnic ? 2.6 : 0;
  if (x.kind === "sunglasses") return formal < 3 && !ethnic && !main.every((q) => q.season.length && q.season.every((s) => s === "Winter")) ? 1.6 : 0;
  if (x.kind === "hat") return formal < 2.2 && !ethnic ? 1.1 : 0;
  // Bangles and heavy traditional jewellery belong with ethnic wear, not with jeans or a T-shirt.
  if (kind === "Bangles and bracelets" && has(words, "bangle|bangles|kada|kadas")) return ethnic ? 1.7 + own : 0;
  if (x.kind === "jewellery") return x.ornate && !ethnic ? 0 : (ethnic && rich && !x.ornate ? 1.1 : 1.7) + own;
  if (x.kind === "bag") return has(words, "backpack") && (ethnic || formal > 3) ? 0 : x.ornate && !(ethnic || formal > 3.4) ? 0 : 1.7 + own;
  if (x.kind === "scarf") return has(words, "dupatta") ? (ethnic ? own * 3 : 0) : of("layer") && !ethnic ? 1.5 + own : 0;
  return own && ethnic ? 1.2 : 0;
}
/** Adds up to two finishing touches the person already owns. They never change which combination it is.
    Different outfits get different ones, and some get none, so the same bangles don't turn up everywhere. */
export function finish(combo, items, avoid = [], { vary = true } = {}) {
  const styles = avoid.length ? stylesOf(combo.parts.map((x) => x.item), combo.occasions) : [];
  const rich = combo.parts.some((x) => x.ethnic && x.festive && x.her), most = combo.parts.length > 4 ? 1 : 2, picks = [], taken = new Set();
  const rated = readAll(items).filter((x) => x.slot === "extra" && !unwanted(x.item, styles, avoid)).map((x) => [suitsExtra(x, combo.parts), x]).filter(([v]) => v > 1);
  // Each kind gets one try, however many of it someone owns: which one is worn changes from outfit to outfit.
  const groups = new Map();
  for (const [v, x] of rated) { const k = accessoryKind(x.item) || x.kind; groups.set(k, [...groups.get(k) ?? [], [v + (vary ? chance(combo.key + x.id) * 1.2 : 0), x]]); }
  const best = [...groups].map(([k, list]) => {
    const [v, x] = list.reduce((a, b) => (b[0] > a[0] || (b[0] === a[0] && b[1].id < a[1].id) ? b : a)), different = new Set(list.map(([, q]) => q.twin)).size;
    // Something someone owns only one or two of comes out now and then, not every time.
    return { x, v: v + (vary ? chance(`${k}/${combo.key}`) * 2 : 0), skip: vary && !["belt", "tie"].includes(x.kind) && chance(`${combo.key}/${k}`) > (rich ? .75 : Math.min(.6, .22 + different * .1)) };
  }).filter((q) => !q.skip).sort((a, b) => b.v - a.v || (a.x.id < b.x.id ? -1 : 1));
  for (const { x } of best) if (picks.length < most && !taken.has(x.kind === "jewellery" && !rich ? "jewellery" : accessoryKind(x.item) || x.kind)) { picks.push(x); taken.add(x.kind === "jewellery" && !rich ? "jewellery" : accessoryKind(x.item) || x.kind); }
  return picks.map((x) => x.id);
}

/** What someone's feedback says about their taste, worked out from facts: pieces they swapped out, and how dressed up they like to be. */
export function tasteOf(feedback, liked = []) {
  const swapped = new Map(), loved = new Map(), said = (r) => feedback.filter((f) => f.reasons.includes(r)).length;
  for (const f of feedback) for (const id of f.replaced ?? []) swapped.set(id, (swapped.get(id) ?? 0) + 1);
  for (const ids of liked) for (const id of ids) loved.set(id, (loved.get(id) ?? 0) + 1);
  return { swapped, loved, dress: Math.max(-3, Math.min(3, said("Too casual") - said("Too formal"))), calm: Math.max(-3, Math.min(3, said("Softer colours") - said("Bolder colours"))), clash: Math.min(3, said("Colours don't match")) };
}
/** Moves outfits up or down to suit that taste. The dressing rules still decide what can be worn at all. */
export function suitTaste(combos, taste) {
  const lift = (c) => {
    const swaps = c.parts.reduce((a, x) => a + Math.min(3, taste.swapped.get(x.id) ?? 0), 0), loves = c.parts.reduce((a, x) => a + Math.min(2, taste.loved.get(x.id) ?? 0), 0);
    return Math.min(4, loves) - Math.min(16, swaps * 5) + taste.dress * (c.formal - 2.8) * 2 - taste.calm * (c.loud ? 2 : -.5) - (c.colour < .4 ? taste.clash * 3 : 0);
  };
  return combos.map((c) => ({ ...c, score: Math.max(5, Math.min(98, Math.round(c.score + lift(c)))) })).sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : 1));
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
  const over = c.parts.find((x) => DRESSY.includes(x.sort) && x.sort !== "waistcoat") ?? c.parts.find((x) => x.sort === "waistcoat");
  if (over) return cap(`${over.main.name} ${{ tuxedo: c.parts.some((x) => x.sort === "waistcoat") ? "three-piece tuxedo" : "tuxedo", suit: c.parts.some((x) => x.sort === "waistcoat") ? "three-piece suit" : "suit", nehru: "Nehru jacket" }[over.sort] ?? over.sort} with ${say(top)}`).slice(0, 80);
  return cap([top, low].filter(Boolean).map(say).join(" with ")).slice(0, 80);
}

// ---------- buying something new ----------
/** What a new piece would add: which clothes it works with, and the outfits it makes possible. */
export function worth(items, piece, min = 74) {
  const it = { ...piece, id: piece.id ?? "new" }, me = read(it);
  if (me.slot === "extra") {
    // An accessory finishes outfits rather than making new ones.
    const base = looks(combine(items, { min: 78 })).filter((c) => finish(c, [it], [], { vary: false }).length);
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
