import { assert, assertEquals } from "jsr:@std/assert@1";
import { accessoryKind, stylesOf, unwanted, clash, readAll, colourMatch, coloursIn, combine, describe, finish, lookOf, looks, nameOf, priority, read, similar, spread, suitTaste, tasteOf, verdict, worth, stock } from "../docs/js/engine.js";

let n = 0;
const it = (category: string, type: string, colour: string, over = {}) => ({ id: `i${++n}`, category, type, title: `${colour} ${type}`, colour, pattern: "Plain", fabric: "", season: [], occasion: [], tags: [], ...over });
const T = "Shirts and Tops", B = "Bottoms", J = "Jackets", S = "Shoes", A = "Accessories", E = "Ethnic Wear";
const white = it(T, "Dress shirt", "white"), tee = it(T, "Short-sleeve T-shirt", "white"), hoodie = it(T, "Hoodie", "pink and red", { pattern: "Graphic print" });
const black = it(B, "Suit trousers", "black"), jeans = it(B, "Jeans", "blue"), oxford = it(S, "Dress shoes", "black"), trainers = it(S, "Low-top sneakers", "white"), slides = it(S, "Slide sandals", "navy blue");
const tux = it(J, "Tuxedo jacket", "black"), puffer = it(J, "Puffer jacket", "blue"), belt = it(A, "Belt", "black"), watch = it(A, "Wristwatch", "silver");
const kurta = it(E, "Kurta", "maroon"), churidar = it(E, "Churidar", "white"), jutti = it(E, "Mojari", "brown"), nehru = it(E, "Nehru jacket", "navy blue"), saree = it(E, "Saree", "red");
const all = [white, tee, hoodie, black, jeans, oxford, trainers, slides, tux, puffer, belt, watch, kurta, churidar, jutti, nehru, saree];
const made = combine(all, { min: 0 }), wears = (...x: any[]) => made.some((c: any) => x.every((i) => c.ids.includes(i.id)));

Deno.test("colours are read from everyday words", () => {
  assertEquals(coloursIn("sage green and off-white").map((c: any) => c.name), ["green", "white"]);
  assertEquals(coloursIn("Navy blue").map((c: any) => c.name), ["navy"]);
  assertEquals(coloursIn("dusty rose").map((c: any) => c.name), ["pink"]);
  assert(colourMatch(read(white), read(black)) > .8);
  assert(colourMatch(read(it(T, "Shirt", "red")), read(it(B, "Jeans", "green"))) < .4);
});
Deno.test("items land in the right place", () => {
  assertEquals([white, black, tux, oxford, belt, kurta, churidar, nehru, jutti, saree].map((i) => read(i).slot), ["top", "bottom", "layer", "shoes", "extra", "top", "bottom", "layer", "shoes", "whole"]);
  assert(read(tee).formal < read(white).formal && read(slides).formal < read(oxford).formal);
});
Deno.test("only wearable combinations are made, each once, from real items", () => {
  assert(wears(white, black, oxford, tux) && wears(tee, jeans, trainers) && wears(kurta, churidar, jutti, nehru) && wears(saree, jutti));
  assert(!wears(hoodie, black, oxford) && !wears(tux, hoodie) && !wears(black, slides) && !wears(kurta, trainers) && !wears(kurta, tux) && !wears(churidar, tee) && !wears(puffer, slides));
  assertEquals(new Set(made.map((c: any) => c.key)).size, made.length);
  for (const c of made as any[]) {
    assert(c.ids.every((id: string) => all.some((i) => i.id === id)));
    for (const s of ["top", "bottom", "layer", "shoes", "whole"]) assert(c.parts.filter((p: any) => p.slot === s).length <= 1);
    assert(!(c.parts.some((p: any) => p.slot === "whole") && c.parts.some((p: any) => p.slot === "bottom")));
    assert(c.occasions.length && describe(c));
  }
  assertEquals(combine(all).map((c: any) => c.key), combine([...all].reverse()).map((c: any) => c.key));      // same clothes, same answer
});
Deno.test("occasions and finishing touches make sense", () => {
  const best = (...x: any[]) => made.find((c: any) => c.ids.length === x.length && x.every((i) => c.ids.includes(i.id))) as any;
  assert(best(kurta, churidar, jutti).occasions.includes("Festive"));
  assert(best(white, black, oxford).occasions.includes("Office") && !best(tee, jeans, trainers).occasions.includes("Office"));
  assertEquals(new Set(finish(best(white, black, oxford), all, [], { vary: false })), new Set([belt.id, watch.id]));
  assert(!finish(best(kurta, churidar, jutti), all).includes(belt.id));
});
Deno.test("the first page is varied and learns from dislikes", () => {
  const tops = Array.from({ length: 6 }, (_, i) => it(T, "Shirt", ["white", "navy", "pink", "olive", "black", "light blue"][i])), lows = ["black", "beige", "grey"].map((c) => it(B, "Trousers", c)), feet = ["white", "brown"].map((c) => it(S, "Loafers", c));
  const c = combine([...tops, ...lows, ...feet]), page = spread(c, 6);
  assert(new Set(page.map((x: any) => x.ids[0])).size >= 5);
  const bad = page[0].ids, again = spread(combine([...tops, ...lows, ...feet]), 1, { disliked: [bad, bad, bad] });
  assert(again[0].key !== page[0].key);
});
Deno.test("buying advice follows the wardrobe", () => {
  const shirts = ["white", "light blue", "pink", "grey"].map((c) => it(T, "Button-up shirt", c)), few = [...shirts, it(B, "Chinos", "beige"), it(B, "Jeans", "blue"), it(S, "Loafers", "brown"), it(S, "Sneakers", "white")];
  const trousers = it(B, "Chinos", "navy"), r = verdict(few, trousers);
  assertEquals(r.call, "buy");
  assert(r.combos.every((c: any) => c.ids.includes(trousers.id)) && r.goesWith.length >= 5);
  const twins = [it(T, "Button-up shirt", "blue"), it(T, "Long-sleeve button-up shirt", "blue"), ...few];
  assertEquals(similar(twins, it(T, "Button-up shirt", "blue")).length, 2);
  assertEquals(verdict(twins, it(T, "Button-up shirt", "blue")).call, "skip");
  assertEquals(verdict([shirts[0]], it(T, "Shirt", "navy")).call, "skip");       // nothing to wear it with
  assert(worth(few, it(A, "Belt", "brown")).accessory && worth(few, it(A, "Belt", "brown")).goesWith.length > 3);
  assert(priority(few, trousers).priority > priority(twins, it(T, "Button-up shirt", "blue")).priority);
});

Deno.test("an outfit is never repeated, however often its clothes were photographed", () => {
  const tees = ["Crew-neck T-shirt", "Short-sleeve T-shirt", "T-shirt"].map((t) => it(T, t, "white")), pants = ["Trousers", "Straight-leg trousers", "Suit trousers"].map((t) => it(B, t, "black"));
  const shirts = ["navy", "maroon", "light blue"].map((c) => it(T, "Long-sleeve button-up shirt", c)), rest = [it(B, "Jeans", "blue"), ...["white", "black"].map((c) => it(S, "Low-top sneakers", c)), it(S, "Loafers", "brown"), it(J, "Bomber jacket", "olive"), it(J, "Denim jacket", "blue")];
  const every = combine([...tees, ...pants, ...shirts, ...rest]), once = looks(every);
  assertEquals(new Set(tees.map((x) => read(x).twin)).size, 1);
  assertEquals(new Set(pants.map((x) => read(x).twin)).size, 1);
  assert(read(shirts[0]).twin !== read(shirts[1]).twin && read(pants[0]).twin !== read(rest[0]).twin);
  assertEquals(new Set(once.map((c: any) => lookOf(c.parts))).size, once.length);
  assert(once.length <= 4 * 2 && every.length > once.length * 5);               // 4 different tops, 2 different bottoms
  assertEquals(new Set(once.map(nameOf)).size, once.length);                    // and no two carry the same name
  assert(new Set(once.map((c: any) => c.parts.find((p: any) => p.slot === "shoes").twin)).size >= 2);
  const liked = every.find((c: any) => !once.includes(c)) as any;
  assert(looks(every, new Set([liked.key])).some((c: any) => c.key === liked.key));
});

Deno.test("outfits wait for enough different clothes, and repeats count once", () => {
  const tee = it(T, "T-shirt", "white"), same = [1, 2, 3].map(() => it(T, "Crew-neck T-shirt", "white")), copy = { ...it(T, "Shirt", "red"), duplicate_of: tee.id };
  const lows = ["black", "blue", "beige", "grey"].map((c) => it(B, "Trousers", c)), feet = ["white", "black", "brown", "red"].map((c) => it(S, "Sneakers", c));
  const few = stock([tee, ...same, copy, ...lows, ...feet]), top = few.rows.find((r: any) => r.slot === "top");
  assertEquals([few.ready, top.have, top.repeats.map((r: any) => r.times)], [false, 1, [5]]);
  assertEquals(few.rows.filter((r: any) => r.slot !== "top").map((r: any) => r.have), [4, 4]);
  const more = ["navy", "pink", "olive"].map((c) => it(T, "Shirt", c));
  assert(stock([tee, ...more, ...lows, ...feet]).ready);                       // no jackets needed
  assert(!stock([tee, ...more, ...lows, ...feet.slice(1), { ...feet[0], waiting: true }]).ready);
});

Deno.test("clothes from different dress codes are never combined", () => {
  const set = { photo_id: "kurta-photo" }, evening = { photo_id: "tux-photo" };
  const polo = it(T, "Polo shirt", "purple"), rose = it(T, "Long-sleeved button-up shirt", "dusty rose"), dress = it(T, "Dress shirt", "white", evening), plainTee = it(T, "T-shirt", "white");
  const pyjama = it(B, "Trousers", "white", set), suitTrousers = it(B, "Trousers", "black", { ...evening, tags: ["formal", "tailored"] }), denim = it(B, "Jeans", "blue"), chinos = it(B, "Chinos", "beige");
  const longKurta = it(E, "Kurta", "white", { ...set, occasion: ["Festive"] }), bandi = it(E, "Nehru-style jacket", "ivory", { ...set, pattern: "embroidery" });
  const tuxedo = it(J, "Tuxedo jacket", "black", evening), vest = it(J, "Waistcoat", "black", evening), bomber = it(J, "Bomber jacket", "olive");
  const loafers = it(S, "Loafers", "black"), kicks = it(S, "Low-top sneakers", "white"), formal = it(S, "Dress shoes", "black"), hood = it(T, "Hoodie", "grey");
  const every = [polo, rose, dress, plainTee, hood, pyjama, suitTrousers, denim, chinos, longKurta, bandi, tuxedo, vest, bomber, loafers, kicks, formal], list = combine(every, { min: 0 }) as any[];
  const worn = (...x: any[]) => list.some((c) => x.every((i) => c.ids.includes(i.id)));
  for (const bad of [[polo, tuxedo], [polo, vest], [plainTee, tuxedo], [rose, tuxedo], [hood, tuxedo], [polo, suitTrousers], [plainTee, suitTrousers], [denim, tuxedo], [chinos, tuxedo], [kicks, tuxedo], [bomber, suitTrousers],
    [pyjama, polo], [pyjama, plainTee], [pyjama, rose], [pyjama, dress], [pyjama, tuxedo], [pyjama, bomber], [longKurta, denim], [longKurta, kicks], [longKurta, tuxedo], [bandi, polo], [bandi, rose], [plainTee, formal], [hood, loafers], [denim, formal]]) {
    assert(!worn(...bad), bad.map((x) => x.title).join(" + "));
  }
  assert(worn(dress, suitTrousers, formal, tuxedo, vest) && worn(longKurta, pyjama, bandi, loafers) && worn(polo, denim, kicks) && worn(polo, chinos, loafers) && worn(plainTee, denim, kicks, bomber) && worn(rose, chinos, loafers));
  assert(list.filter((c) => c.ids.includes(vest.id)).every((c) => c.ids.includes(tuxedo.id)));       // a three-piece stays together
  const known = readAll(every), check = (...x: any[]) => clash(x.map((i) => known.find((k: any) => k.id === i.id)));
  assert(check(polo, suitTrousers, tuxedo, loafers) && check(pyjama, plainTee, kicks) && check(dress, suitTrousers, tuxedo, bomber, formal));
  assertEquals(check(dress, suitTrousers, tuxedo, vest, formal), null);
  assert(clash(readAll([it(T, "Polo shirt", "black", { occasion: ["Casual"] }), it(B, "Trousers", "white", { occasion: ["Office", "Festive"] })])));
});

Deno.test("accessories someone doesn't want are left out, everywhere or only in some styles", () => {
  const A = "Accessories", bangles = it(A, "Bangles", "gold", { title: "Gold-tone bangles" }), watch = it(A, "Wristwatch", "silver"), brooch = it(A, "Brooch", "gold", { title: "Leaf brooch" }), bracelet = it(A, "Bracelet", "gold"), every = { vary: false };
  assertEquals([bangles, watch, brooch].map(accessoryKind), ["Bangles and bracelets", "Watches", ""]);
  assertEquals(accessoryKind(it(A, "Scarf", "red", { title: "Tie-dye scarf" })), "Scarves and stoles");
  const never = [{ what: "Bangles and bracelets", styles: [] }], festive = [{ what: "Bangles and bracelets", styles: ["Festive"] }];
  assert(unwanted(bangles, [], never) && !unwanted(watch, [], never) && !unwanted(it(T, "T-shirt", "gold", { title: "Bangles tee" }), [], never));
  assert(unwanted(bangles, ["Festive", "Party"], festive) && !unwanted(bangles, ["Casual"], festive));
  assert(unwanted(brooch, [], [{ what: "brooches".slice(0, 6), styles: [] }]));
  assertEquals(stylesOf([it(E, "Kurta", "white")], ["Diwali party"]), ["Party", "Festive", "Ethnic"]);
  const clothes = [it(T, "Shirt", "white"), it(B, "Chinos", "navy"), it(S, "Loafers", "brown"), watch, bracelet], [c] = combine(clothes, { min: 0 }) as any[];
  assert(finish(c, clothes, [], every).includes(bracelet.id) && finish(c, clothes, [], every).includes(watch.id));
  assert(!finish(c, [...clothes, bangles], [], every).includes(bangles.id));       // bangles are for ethnic wear
  assertEquals(finish(c, clothes, [...never, { what: "Watches", styles: [] }], every), []);
});

Deno.test("women's outfits follow how women really dress", () => {
  const D = "Other", own = (p: string, o = {}) => ({ photo_id: p, ...o });
  const kurti = it(E, "Kurti", "pink", { pattern: "Floral", tags: ["short kurti"] }), long = it(E, "Kurta", "teal", { tags: ["longline"] });
  const kameez = it(E, "Kameez", "purple", own("a", { pattern: "Embroidered" })), salwar = it(E, "Trousers", "purple", own("a", { pattern: "Embroidered" })), other = it(E, "Kameez", "olive", own("b", { pattern: "Embroidered" })), otherLow = it(E, "Trousers", "olive", own("b"));
  const lehenga = it(E, "Lehenga skirt", "red", own("c", { pattern: "Embroidered" })), choli = it(E, "Blouse", "red", own("c", { pattern: "Embroidered" })), sari = it(E, "Sari", "blue", own("d")), sariBlouse = it(E, "Sari blouse", "blue", own("d"));
  const crop = it(T, "Crop top", "white"), big = it(T, "Oversized shirt", "white", { tags: ["oversized"] }), tee = it(T, "T-shirt", "black");
  const maxi = it(B, "Maxi skirt", "rust"), mini = it(B, "Denim mini skirt", "blue"), skinny = it(B, "Skinny jeans", "blue"), wideJeans = it(B, "Wide-leg jeans", "blue"), plainJeans = it(B, "Jeans", "blue"), leggings = it(B, "Leggings", "black"), palazzo = it(B, "Wide-leg trousers", "black");
  const maxiDress = it(D, "Maxi dress", "white"), miniDress = it(D, "Mini dress", "black"), denimJacket = it(J, "Denim jacket", "blue"), cardigan = it(J, "Cardigan", "beige");
  const kicks = it(S, "Low-top sneakers", "white"), runners = it(S, "Running shoes", "white"), sandal = it(S, "Strappy sandals", "tan"), jutti = it(S, "Juttis", "gold"), loafer = it(S, "Loafers", "black");
  const every = [kurti, long, kameez, salwar, other, otherLow, lehenga, choli, sari, sariBlouse, crop, big, tee, maxi, mini, skinny, wideJeans, plainJeans, leggings, palazzo, maxiDress, miniDress, denimJacket, cardigan, kicks, runners, sandal, jutti, loafer];
  const known = readAll(every), why = (...x: any[]) => clash(x.map((i) => known.find((k: any) => k.id === i.id)));
  for (const bad of [[kurti, skinny, sandal], [kurti, plainJeans, sandal], [long, wideJeans, sandal], [kameez, wideJeans, jutti], [kurti, palazzo, kicks], [kurti, palazzo, loafer], [kameez, otherLow, jutti], [other, salwar, jutti],
    [crop, maxi, sandal, denimJacket], [crop, mini, kicks, denimJacket], [crop, maxi, kicks], [big, maxi, sandal], [crop, mini, runners], [maxiDress, kicks], [maxiDress, runners], [miniDress, runners], [crop, leggings, sandal],
    [choli, palazzo, jutti], [choli, maxi, sandal], [crop, lehenga, jutti], [choli, sari, jutti], [sariBlouse, lehenga, jutti], [kameez, lehenga, jutti], [tee, maxiDress, sandal]]) {
    assert(why(...bad), bad.map((x) => x.title).join(" + "));
  }
  for (const good of [[kurti, wideJeans, sandal], [kurti, leggings, jutti], [kurti, palazzo, sandal], [long, leggings, jutti], [kameez, salwar, jutti], [choli, lehenga, jutti], [sari, sariBlouse, jutti], [crop, maxi, sandal, cardigan], [crop, mini, kicks], [tee, plainJeans, kicks, denimJacket], [maxiDress, sandal], [miniDress, kicks, denimJacket], [tee, leggings, kicks]]) {
    assertEquals(why(...good), null, good.map((x) => x.title).join(" + "));
  }
  const list = combine(every) as any[];
  for (const c of list) assertEquals(clash(c.parts), null);
  assert(list.some((c) => [lehenga, choli].every((x) => c.ids.includes(x.id))) && list.some((c) => [sari, sariBlouse].every((x) => c.ids.includes(x.id))) && !list.some((c) => c.ids.includes(sari.id) && !c.ids.includes(sariBlouse.id)));
  assert(clash(readAll([it(E, "Kurta", "white"), it(B, "Slim jeans", "blue"), jutti])) === null);       // a man's short kurta with jeans is normal
});

Deno.test("the same accessory doesn't turn up in every outfit", () => {
  const tops = ["white", "navy", "pink", "olive", "black", "light blue"].map((c) => it(T, "Shirt", c)), lows = ["black", "beige", "grey", "navy"].map((c) => it(B, "Trousers", c)), feet = ["white", "brown"].map((c) => it(S, "Loafers", c));
  const ring = it(A, "Ring", "gold"), watch = it(A, "Wristwatch", "silver"), bag = it(A, "Handbag", "black"), clothes = [...tops, ...lows, ...feet, ring, watch, bag], list = looks(combine(clothes)) as any[];
  assert(list.length >= 15);
  for (const x of [ring, watch, bag]) { const n = list.filter((c) => finish(c, clothes).includes(x.id)).length / list.length; assert(n > 0 && n < .6, `${x.title}: ${n}`); }
  assertEquals(finish(list[0], clothes), finish(list[0], clothes));
});

Deno.test("feedback moves later outfits, but never past the dressing rules", () => {
  const base = combine(all), of = (list: any[], id: string) => list.filter((c: any) => c.ids.includes(id)).reduce((a: number, c: any) => a + c.score, 0);
  const said = (over: any) => ({ reasons: [], replaced: [], ...over });
  const swapped = suitTaste(base, tasteOf([said({ replaced: [jeans.id] }), said({ replaced: [jeans.id] })]));
  assert(of(swapped, jeans.id) < of(base, jeans.id));
  assertEquals(new Set(swapped.map((c: any) => c.key)), new Set(base.map((c: any) => c.key)));
  const relaxed = suitTaste(base, tasteOf([said({ reasons: ["Too formal"] }), said({ reasons: ["Too formal"] })]));
  assert(of(relaxed, tux.id) < of(base, tux.id));
  assertEquals(suitTaste(base, tasteOf([])).map((c: any) => c.score), base.map((c: any) => c.score));
});
