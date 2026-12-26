// Style Intelligence: Outfit Combinations, Wardrobe Gap Analysis and Shop Before You Buy.
import { ok, picture, run, saveGarment, sb, shopLink, shrink } from "./api.js?v=20261226d";
import { coloursIn, combine, describe, finish, fits as meantFor, keyOf, lookOf, looks, nameOf, OCCASIONS, priority, read, similar, spread, stylesOf, suitTaste, tasteOf, unwanted, verdict, worth } from "./engine.js?v=20261226d";
import { able, atOnce, lift, rest } from "./garments.js?v=20261226d";
import { board, busy, CATS, cleaned, crop, dropped, esc, garment, gone, hasLook, mine, minimum, outfit, outfitMedia, parts, plenty, tryOn, wornLine } from "./views.js?v=20261226d";

const rupee = (n) => `₹${Number(n).toLocaleString("en-IN")}`;
const many = (n, one, more = one + "s") => `${n.toLocaleString("en-IN")} ${n === 1 ? one : more}`;
const DOTS = { white: "#fff", grey: "#8d8d8d", navy: "#1c2a4a", "light blue": "#a9cbee", green: "#3f8a55", pink: "#eca0b8", maroon: "#6e1a2a", olive: "#6b6b2e", blue: "#2f66c4", black: "#111", beige: "#dcc9a3", tan: "#c49a6c", brown: "#6d4526", teal: "#1f8a8a", mustard: "#d3a02c", gold: "#cfa53a", yellow: "#efc437", rust: "#a64b2a", peach: "#f5b08c", orange: "#e27a27", lavender: "#bba7dd", purple: "#6c3f96", red: "#c62828" };
const dot = (text) => { const c = coloursIn(text)[0]; return c ? `<i class="dot" style="background:${DOTS[c.name] ?? "#ccc"}" aria-hidden="true"></i>` : ""; };
const NEED = 4, PAGE = 12, BUDGETS = [1000, 2000, 3000, 5000, 10000];
const back = `<button class="small-link" data-go="style">← Style Intelligence</button>`;
const empty = (S) => `<div class="card empty"><div class="symbol" aria-hidden="true">✦</div><h3>Your closet needs a few more pieces.</h3><p class="muted">Add a few tops, bottoms and shoes, and this comes to life.</p><button class="btn primary" data-go="add">Add photos →</button></div>`;
export const freshStyle = () => ({ occasion: "All", season: "Any", count: PAGE, page: [], pageFor: "", noting: false, notesOff: false, gapsBusy: false, shops: {}, link: "", checking: "", need: null, product: null, history: "All", preparing: null });

// ---------- shared facts, worked out once per wardrobe ----------
let memo = { key: "", all: [] };
function everything(S) {
  const items = mine(S), key = items.map((i) => [i.id, i.category, i.type, i.title, i.colour, i.pattern, i.fabric, i.season, i.occasion, i.tags].join("~")).join("|") + S.profile.build, liked = S.outfits.filter((o) => o.feedback === "up").map((o) => o.item_ids), full = key + S.feedback.map((f) => f.id) + liked;
  // `every` is each wearable version; `all` is what a person would call an outfit, each look once.
  if (memo.key !== full) { const every = suitTaste(combine(items, { build: S.profile.build }), tasteOf(S.feedback, liked)).filter((c) => c.score >= 68); memo = { key: full, every, all: looks(every), items, worth: new Map(), rank: new Map() }; }
  return memo;
}
const remember = (S, kind, id, make) => { const m = everything(S)[kind]; if (!m.has(id)) m.set(id, make()); return m.get(id); };
/** The wearable core of a saved outfit, without its finishing touches, so it can be matched to the engine's version. */
const coreOf = (S, o) => keyOf(o.item_ids.filter((id) => { const i = S.items.find((x) => x.id === id); return !i || read(i).slot !== "extra"; }));
const rowsOf = (S) => { const m = new Map(); for (const o of S.outfits) if (o.kind === "combo" && !o.revised_at) { const k = coreOf(S, o); if (!m.has(k) || o.saved || o.feedback || o.look_items) m.set(k, o); } return m; };
const byId = (S, ids) => ids.map((id) => S.items.find((i) => i.id === id)).filter(Boolean);
/** Too small in its photo to be anything but a blur, such as a ring in a full-length picture. */
const speck = (S, i) => { const p = S.photos.find((x) => x.id === i.photo_id); return Boolean(p) && Math.sqrt(i.box.w * p.width * i.box.h * p.height) < 60; };
/** Everything in a combination, finishing touches included, minus any accessory the person doesn't want. */
function full(S, c) {
  const r = c.row, avoid = S.profile.avoid;
  if (r && (r.saved || hasLook(S, r))) return r.item_ids;
  // A kept outfit remembers which accessories were taken out of it.
  const touches = remember(S, "worth", "x" + c.key + JSON.stringify(avoid), () => finish(c, everything(S).items.filter((i) => read(i).slot !== "extra" || !speck(S, i)), avoid));
  // Only touches that still suit it stay, so one that was taken out never comes back.
  if (r) return r.item_ids.filter((id) => { const i = S.items.find((x) => x.id === id); return i && (read(i).slot !== "extra" || touches.includes(id) && !unwanted(i, stylesOf(c.parts.map((x) => x.item), suited(c, r)), avoid)); });
  return [...c.ids, ...touches];
}

/** Outfits already dealt with: the ones someone had restyled or hid, and what each restyled one became. */
const settled = (S) => new Set([...S.feedback.filter((f) => f.kind !== "picture" && !(f.kind === "change" && S.outfits.some((o) => o.id === f.outfit_id && o.item_ids.join() === f.item_ids.join()))).map((f) => f.item_ids), ...S.outfits.filter((o) => o.revised_at).map((o) => o.item_ids)].map((ids) => coreOf(S, { item_ids: ids })));

/** Which combinations to show. The order is kept while someone browses, so cards never jump about. */
function page(S) {
  const V = S.style, rows = rowsOf(S), { every, all } = everything(S), forKey = [V.occasion, V.season, memo.key.length, all.length].join();
  // Turning an outfit down hides the look itself, not just that version of it.
  const no = new Set(every.filter((c) => rows.get(c.key)?.feedback === "down").map((c) => lookOf(c.parts)));
  // Neither does an outfit they had restyled come back as it was, and the new version has its own place at the top.
  const over = settled(S);
  const fine = every.filter((c) => {
    const r = rows.get(c.key);
    return !over.has(c.key) && !(r && r.score < 50) && !no.has(lookOf(c.parts)) && (V.occasion === "All" || suited(c, r).includes(V.occasion)) && (V.season === "Any" || !c.season.length || c.season.includes(V.season));
  });
  if (V.pageFor !== forKey) { V.page = []; V.pageFor = forKey; }
  const pictured = new Set([...rows].filter(([, r]) => hasLook(S, r)).map(([k]) => k));
  const good = looks(fine, new Set([...V.page, ...pictured, ...[...rows].filter(([, r]) => r.saved || r.feedback === "up").map(([k]) => k)]));
  const live = new Map(good.map((c) => [c.key, c]));
  V.page = V.page.filter((k) => live.has(k));
  // Outfits that already have a model picture open the page, so nobody has to hunt for one they made.
  if (!V.page.length) V.page = good.filter((c) => pictured.has(c.key)).slice(0, V.count).map((c) => c.key);
  if (V.page.length < Math.min(V.count, good.length)) {
    const sets = (f) => S.outfits.filter(f).map((o) => o.item_ids), shown = new Set(V.page);
    V.page.push(...spread(good.filter((c) => !shown.has(c.key)), V.count - V.page.length, { liked: sets((o) => o.feedback === "up" || o.saved), disliked: sets((o) => o.feedback === "down") }).map((c) => c.key));
  }
  // Two outfits never carry the same name: the second is called by its clothes instead.
  const said = new Set();
  V.named = new Map();
  for (const k of V.page) {
    const t = rows.get(k)?.title;
    if (t && said.has(t.toLowerCase())) V.named.set(k, nameOf(live.get(k)));
    else if (t) said.add(t.toLowerCase());
  }
  return { list: V.page.map((k) => ({ ...live.get(k), row: rows.get(k), name: V.named.get(k) })), total: good.length };
}
/** What an outfit is for: the stylist's notes, minus anything its own clothes aren't meant for. */
const suited = (c, r) => { const said = (r?.occasions ?? []).filter((o) => meantFor(c.parts.filter((x) => x.slot !== "extra"), o)); return said.length ? said : c.occasions; };
const facts = (c) => ({ title: c.name ?? c.row?.title ?? nameOf(c), style: c.row?.reason ?? describe(c), score: c.row?.score ?? c.score, occasions: suited(c, c.row) });
const badge = (n) => `<span class="score ${n >= 85 ? "top" : ""}" title="How well these pieces go together, out of 100"><b>${n}</b>% match</span>`;

const model = (S, c) => c.row && (S.dressing.includes(c.row.id) || c.row.item_ids.join() === full(S, c).join()) ? tryOn(S, c.row) : `<button class="btn try-on" data-combo-do="look" data-key="${esc(c.key)}">✦ See it on a model</button>`;
const comboCard = (S, c) => {
  const f = facts(c), r = c.row;
  return `<article class="outfit-card combo">${r && hasLook(S, r) && !S.dressing.includes(r.id) ? `<div class="combo-open">${outfitMedia(S, r)}${badge(f.score)}</div>` : `<button class="combo-open" data-combo="${esc(c.key)}" aria-label="See the pieces in ${esc(f.title)}">${board(S, byId(S, full(S, c)))}${badge(f.score)}</button>`}<div class="outfit-content"><div class="tags">${f.occasions.map((o) => `<span>${esc(o)}</span>`).join("")}</div><h3>${esc(f.title)}</h3><p class="muted">${esc(f.style)}</p>${wornLine(S, byId(S, full(S, c)), (i) => `data-combo-drop="${i.id}" data-key="${esc(c.key)}"`)}${dropped(S, r)}<div class="outfit-buttons">${model(S, c)}<div class="feedback"><button data-combo-do="up" data-key="${esc(c.key)}" aria-pressed="${r?.feedback === "up"}">${r?.feedback === "up" ? "♥ Liked" : "♡ Like"}</button><button data-combo-do="down" data-key="${esc(c.key)}">✎ Change it</button></div><div class="outfit-actions"><button class="btn primary" data-combo-do="save" data-key="${esc(c.key)}" aria-pressed="${Boolean(r?.saved)}">${r?.saved ? "✓ Saved" : "Save outfit"}</button><button class="btn light" data-combo="${esc(c.key)}">See the pieces</button></div></div></div></article>`;
};
/** The first outfits on Home, straight from someone's own clothes. They're ready at once, before any plan is made. */
const preview = (S) => {
  const rows = rowsOf(S), over = settled(S), all = everything(S).all.filter((c) => { const r = rows.get(c.key); return !over.has(c.key) && r?.feedback !== "down" && !(r && r.score < 50); });
  if (!all.length) return "";
  return `<div class="section-heading"><div><h2>${S.outfits.some((o) => o.kind === "plan") ? "Ready to wear" : "Your first outfits are ready"}</h2><p class="muted">Made from the clothes you just added.</p></div><button class="text-action" data-go="combos">See all ${all.length.toLocaleString("en-IN")} →</button></div><div class="three-col">${spread(all, 3).map((c) => comboCard(S, { ...c, row: rows.get(c.key) })).join("")}</div>`;
};
/** What someone's own wardrobe can tell them, each leading somewhere useful. */
const insights = (S) => {
  const { every, all, items } = everything(S);
  if (!all.length) return "";
  const looksOf = new Map();
  for (const c of every) for (const id of c.ids) looksOf.set(id, (looksOf.get(id) ?? new Set()).add(lookOf(c.parts)));
  const use = (i) => looksOf.get(i.id)?.size ?? 0, clothes = items.filter((i) => ["top", "bottom", "whole"].includes(read(i).slot));
  const star = clothes.reduce((a, b) => (use(b) > use(a) ? b : a), clothes[0]), quiet = clothes.find((i) => !use(i));
  const card = (tag, title, text, attr, label, i) => `<article class="insight opens">${i ? `<div class="insight-pic">${garment(S, i)}</div>` : ""}<div><span class="tag">${tag}</span><h3>${title}</h3><p class="muted">${text}</p><button class="text-action stretch" ${attr}>${label} →</button></div></article>`;
  return `<div class="section-heading"><div><h2>From your wardrobe</h2><p class="muted">What your ${many(items.length, "piece")} can do.</p></div></div><div class="insights">${card("YOUR OUTFITS", `${many(all.length, "outfit")} to try`, "Made only from clothes you own.", `data-go="combos"`, "See them all")}${use(star) ? card("HARDEST WORKER", esc(star.title), `It works in ${many(use(star), "outfit")}.`, `data-item="${star.id}"`, "See this piece", star) : ""}${quiet ? card("NEEDS A PARTNER", esc(quiet.title), "It doesn't pair well with anything yet.", `data-go="gaps"`, "See what would help", quiet) : ""}</div>`;
};
const preparing = (S) => !S.style.preparing && !able() && mine(S).some((i) => !S.cutouts[i.id]) ? `<div class="prep"><div><strong>Want your clothes picture-perfect?</strong><p class="muted">Open this page once on a computer and we'll lift each piece off its background. The results will then show here too. This device doesn't have enough free memory for it.</p></div></div>` : S.style.preparing ? `<div class="prep" role="status">${busy("")}<div><strong>Getting your clothes picture-perfect: ${S.style.preparing.done} of ${S.style.preparing.all}</strong><p class="muted">We're lifting each piece off its background, on your device. It happens once, and you can keep browsing.</p></div></div>` : "";

/** Outfits changed at someone's own request, kept together so they're easy to find again. */
const restyled = (S) => { const list = S.outfits.filter((o) => o.kind === "combo" && o.revised_at && o.feedback !== "down").sort((a, b) => (a.revised_at < b.revised_at ? 1 : -1)).slice(0, 6); return list.length ? `<h2>Restyled for you</h2><div class="three-col">${list.map((o) => outfit(S, o, "")).join("")}</div><h2>More to try</h2>` : ""; };

export const styleViews = {
  preview,
  insights,
  style: () => {
    const U = (id, w) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=80`;
    const card = (go, look, icon, title, name, text, pill, art, foot) => `<article class="feature-card ${look}"><div class="card-content"><div class="card-icon" aria-hidden="true">${icon}</div><h2>${title}</h2><p>${text}</p><span class="card-pill">${pill}</span></div>${art}<div class="card-footer"><strong>${foot}</strong><span class="arrow" aria-hidden="true">→</span></div><button class="card-link" data-go="${go}" aria-label="Open ${name}"></button></article>`;
    const quick = (icon, title, text) => `<div class="quick-item"><span class="quick-icon" aria-hidden="true">${icon}</span><div><strong>${title}</strong><small>${text}</small></div></div>`;
    return `<div class="si"><section class="si-hero"><div class="hero-copy"><span class="eyebrow">STYLE INTELLIGENCE</span><h1>Smarter style<br>from <em>your wardrobe.</em></h1><p>Discover new looks, find what's missing and make better buying decisions.</p></div>
<div class="hero-visual" aria-hidden="true"><div class="orange-shape"></div><div class="spark">✳</div><img class="hero-person" src="img/style-man.webp" alt=""><div class="floating-closet">${["1596755094514-f87e34085b2c", "1541099649105-f69ad21f3246", "1542291026-7eec264c27ff", "1572635196237-14b3f281503f"].map((x) => `<img src="${U(x, 300)}" alt="">`).join("")}</div><div class="hero-note">✦ Your wardrobe has more possibilities.</div></div></section>
<section class="feature-grid" aria-label="Style Intelligence features">${card("combos", "", "❖", "Outfit <br>Combinations", "Outfit Combinations", "Explore fresh looks made from the clothes you already own.", "FROM YOUR WARDROBE", `<img class="card-art" src="img/style-tee.webp" alt="">`, "Discover your combinations")}${card("gaps", "dark", "◎", "Wardrobe <br>Gap Analysis", "Wardrobe Gap Analysis", "Find missing essentials that unlock more looks from your wardrobe.", "PERSONALISED FOR YOU", `<img class="card-art" src="img/style-bomber.webp" alt="">`, "See what your wardrobe needs")}${card("check", "", "⚖", "Shop Before <br>You Buy", "Shop Before You Buy", "Check if a product fits your style and wardrobe before you purchase.", "BUY WITH CONFIDENCE", `<img class="card-art framed" src="${U("1551028719-00167b16eac5", 600)}" alt="">`, "Check your next purchase")}</section>
<section><div class="si-heading"><h2>Your wardrobe, working harder.</h2><p>Three ways modo. helps you get more from what you own.</p></div><div class="quick-row">${quick("✧", "More ways to wear", "Find combinations you haven't tried.")}${quick("＋", "Smarter additions", "Fill the gaps that matter.")}${quick("♡", "Better buying decisions", "See how new pieces fit your closet.")}</div></section></div>`;
  },

  combos: (S) => {
    const V = S.style, all = everything(S).all;
    if (!plenty(S)) return `${back}<div class="eyebrow">Outfit Combinations</div><h1>Almost ready to mix and match.</h1>${minimum(S)}`;
    if (!all.length) return `${back}<h1>Outfit combinations.</h1>${empty(S)}`;
    const { list, total } = page(S), chip = (v, on, name, label = v) => `<button class="chip ${on ? "active" : ""}" aria-pressed="${on}" data-${name}="${v}">${label}</button>`;
    return `${back}<div class="row wrap"><div><div class="eyebrow">Outfit Combinations</div><h1>${many(total, "outfit")} to try.</h1><p class="lead">Every one uses only clothes you own, best matches first. Each look appears once, in its best version.</p></div></div>
<div class="filters"><div class="chips" role="group" aria-label="Occasion">${["All", ...OCCASIONS].map((o) => chip(o, V.occasion === o, "occasion")).join("")}</div><label>Season <select id="season-filter">${["Any", "Summer", "Monsoon", "Autumn", "Winter", "Spring"].map((x) => `<option ${x === V.season ? "selected" : ""}>${x}</option>`).join("")}</select></label></div>
${restyled(S)}${preparing(S)}${V.noting ? `<p class="muted" role="status">${busy("Adding a stylist's notes to these…")}</p>` : ""}
${list.length ? `<div class="three-col">${list.map((c) => comboCard(S, c)).join("")}</div><p class="muted count">Showing ${many(list.length, "outfit")} of ${total.toLocaleString("en-IN")}${V.occasion === "All" ? "" : ` for ${V.occasion.toLowerCase()}`}.</p>${list.length < total ? `<button class="btn light more" data-style="more">Show more</button>` : ""}` : `<div class="card empty"><h3>Nothing for ${esc(V.occasion === "All" ? V.season.toLowerCase() : V.occasion.toLowerCase())} yet.</h3><p class="muted">${V.occasion === "Festive" ? "Add a kurta or another festive piece and it will show up here." : "Try another occasion or season."}</p>${V.occasion === "Festive" ? `<button class="btn light" data-go="gaps">See what's missing</button>` : ""}</div>`}`;
  },

  gaps: (S) => {
    const V = S.style, R = S.report, own = mine(S), P = S.profile;
    if (own.length < NEED) return `${back}<h1>Wardrobe gap analysis.</h1>${empty(S)}`;
    const go = (label) => `<button class="btn primary" data-style="analyse" ${V.gapsBusy ? "disabled" : ""}>${V.gapsBusy ? busy("Studying your wardrobe…") : label}</button>`;
    if (!R) return `${back}<div class="eyebrow">Wardrobe Gap Analysis</div><h1>What's your wardrobe missing?</h1><p class="lead">We'll look at everything you own and find the few pieces that would open up the most new outfits. Nothing is suggested just because a shelf is empty.</p><div class="card start"><h3>${many(own.length, "piece")} ready to analyse</h3><p class="muted">It takes about half a minute.</p>${V.error ? `<p class="error" role="alert">${esc(V.error)}</p>` : ""}${go("Analyse my wardrobe →")}</div>`;
    const list = measured(S), { every, all } = everything(S), changed = own.some((i) => i.created_at > R.created_at);
    const count = (list) => new Set(list.map((c) => lookOf(c.parts))).size, seen = new Map(own.map((i) => [i.id, new Set()]));
    every.forEach((c) => c.ids.forEach((id) => seen.get(id)?.add(lookOf(c.parts))));
    const use = new Map([...seen].map(([id, s]) => [id, s.size]));
    const worn = own.filter((i) => !["extra", "none"].includes(read(i).slot)).sort((a, b) => use.get(b.id) - use.get(a.id)), quiet = worn.filter((i) => !use.get(i.id));
    const cover = OCCASIONS.map((o) => [o, count(every.filter((c) => c.occasions.includes(o)))]), most = Math.max(1, ...cover.map((c) => c[1]));
    return `${back}<div class="row wrap"><div><div class="eyebrow">Wardrobe Gap Analysis</div><h1>The bigger picture.</h1></div>${go("Analyse again")}</div>
${changed ? `<p class="flag">You've added clothes since this analysis. Run it again for fresh ideas.</p>` : ""}${V.error ? `<p class="error" role="alert">${esc(V.error)}</p>` : ""}
<section class="card assess"><div><h2>Overall assessment</h2><p>${esc(R.summary)}</p><div class="tags good">${R.strengths.map((s) => `<span>✓ ${esc(s)}</span>`).join("")}</div>
<div class="stats"><div><b>${own.length}</b><span>pieces</span></div><div><b>${all.length.toLocaleString("en-IN")}</b><span>good outfits</span></div><div><b>${list.length}</b><span>useful ${list.length === 1 ? "gap" : "gaps"}</span></div></div>
${worn[0] && use.get(worn[0].id) ? `<p class="muted">Hardest worker: <b>${esc(worn[0].title)}</b>, in ${many(use.get(worn[0].id), "outfit")}.${quiet.length ? ` ${quiet.length === 1 ? `Not matching anything yet: <b>${esc(quiet[0].title)}</b>.` : `${quiet.length} pieces don't match anything well yet.`}` : ""}</p>` : ""}</div>
<div><h3>Where your outfits can take you</h3><dl class="cover">${cover.map(([o, n]) => `<dt>${o}</dt><dd><span style="width:${n ? Math.max(3, n * 100 / most) : 0}%"></span></dd><dd class="n">${n.toLocaleString("en-IN")}</dd>`).join("")}</dl></div></section>
<div class="section-heading"><div><h2>Missing essentials</h2><p class="muted">Ranked by how much each would do for the clothes you already have.</p></div><label class="budget">Budget per item <select id="budget"><option value="">Any price</option>${BUDGETS.map((b) => `<option value="${b}" ${P.budget === b ? "selected" : ""}>Up to ${rupee(b)}</option>`).join("")}</select></label></div>
${list.length ? list.map((g) => gapCard(S, g)).join("") : `<div class="card empty"><h3>No real gaps found.</h3><p class="muted">Your wardrobe already covers itself well. We'd rather say so than sell you something.</p></div>`}`;
  },

  check: (S) => {
    const V = S.style, own = mine(S);
    const list = S.products.filter((p) => ({ All: true, Saved: p.saved, Purchased: p.status !== "checked" })[V.history]);
    return `${back}<div class="eyebrow">Shop Before You Buy</div><h1>Will it earn its place?</h1><p class="lead">Show us something you're thinking of buying. We'll try it with the clothes you own and give you a straight answer.</p>
${own.length < NEED ? empty(S) : `<section class="card check"><form id="link-form"><label for="p-url">Paste a product link</label><div class="entry"><input id="p-url" type="url" inputmode="url" placeholder="https://www.myntra.com/..." value="${esc(V.link)}" ${V.checking ? "disabled" : ""}><button class="btn primary" ${V.checking ? "disabled" : ""}>Check it →</button></div><p class="muted">Myntra, Amazon, AJIO, Flipkart, Snitch and other big shops.</p></form><div class="or"><span>or</span></div><div class="drop"><label class="btn light" for="p-photo">Upload a screenshot or photo</label><input type="file" id="p-photo" accept="image/jpeg,image/png,image/webp" ${V.checking ? "disabled" : ""}><p class="muted">Show one product clearly.</p></div></section>
${V.checking ? `<div class="prep" role="status">${busy("")}<div><strong>${esc(V.checking)}</strong><p class="muted">This usually takes under a minute.</p></div></div>` : ""}
${V.need ? `<div class="ask"><div><strong>${esc(V.need.store)} didn't share the picture for that link</strong><p class="muted" style="margin:4px 0 0">Take a screenshot of the product page and add it here. We'll keep the link${V.need.title ? ` for “${esc(V.need.title)}”` : ""}.</p></div><label class="btn primary" for="p-photo">Add screenshot</label></div>` : ""}
${V.error ? `<p class="error" role="alert">${esc(V.error)}</p>` : ""}`}
${S.products.length ? `<div class="section-heading"><div><h2>Your shopping history</h2><p class="muted">Everything you've checked so far.</p></div><div class="chips">${["All", "Saved", "Purchased"].map((x) => `<button class="chip ${V.history === x ? "active" : ""}" aria-pressed="${V.history === x}" data-history="${x}">${x}</button>`).join("")}</div></div>${list.length ? `<div class="category-grid">${list.map((p) => { const v = judge(S, p); return `<article class="wardrobe-item"><button class="open" data-product="${p.id}">${garment(S, p)}<div class="details"><span class="call ${v.call}">${CALLS[v.call][0]}</span><strong>${esc(p.title)}</strong><small>${esc([p.brand || p.store, p.price ? rupee(p.price) : ""].filter(Boolean).join(" · "))}</small>${p.status !== "checked" ? `<small>${p.status === "added" ? "In your wardrobe" : "Purchased"}</small>` : p.saved ? "<small>Saved for later</small>" : ""}</div></button></article>`; }).join("")}</div>` : `<p class="muted">Nothing here yet.</p>`}` : ""}`;
  },

  product: (S) => {
    const p = S.products.find((x) => x.id === S.style.product);
    if (!p) return `${back}<div class="card empty"><h3>That product is no longer in your history.</h3><button class="btn light" data-go="check">Check another</button></div>`;
    const v = judge(S, p), a = p.advice?.key === factKey(p, v) ? p.advice : null, twins = byId(S, v.twins.map((t) => t.id)), show = spread(v.combos, 6), writing = S.style.writing === p.id;
    const facts = [["Category", p.category], ["Type", p.type], ["Colour", p.colour], ["Pattern", p.pattern], ["Fabric", p.fabric], ["Season", p.season.join(", ")], ["Occasion", p.occasion.join(", ")]].filter((x) => x[1]);
    return `<button class="small-link" data-go="check">← All checks</button>
<section class="card verdict ${v.call}"><div class="verdict-photo">${garment(S, p)}</div><div><span class="call ${v.call}">${CALLS[v.call][0]}</span><h1>${esc(a?.headline || CALLS[v.call][1])}</h1><p class="lead">${esc(a?.explanation || plainly(S, p, v))}</p>${a?.better_idea ? `<p class="better"><b>A better idea:</b> ${esc(a.better_idea)}</p>` : ""}${writing ? `<p class="muted" role="status">${busy("Writing up the details…")}</p>` : ""}
<div class="stats"><div><b>${v.total}</b><span>out of 100</span></div><div><b>${v.goesWith.length}</b><span>of your pieces go with it</span></div><div><b>${v.accessory ? "" : "+"}${v.combos.length.toLocaleString("en-IN")}</b><span>${v.accessory ? "outfits it can finish" : "new outfits"}</span></div></div></div></section>
<section class="card about"><div><h2>${esc(p.title)}</h2><p class="muted">${esc([p.brand, p.store, p.price ? rupee(p.price) : "Price not given"].filter(Boolean).join(" · "))}</p><dl class="facts">${facts.map(([x, y]) => `<dt>${x}</dt><dd>${x === "Colour" ? dot(y) : ""}${esc(y)}</dd>`).join("")}</dl><button class="small-link" data-style="fix">Something wrong? Correct these details</button></div>
<div class="outfit-buttons">${p.url ? `<a class="btn primary full" href="${esc(shopLink(p.url))}" target="_blank" rel="noopener noreferrer">View at ${esc(p.store)} ↗</a>${/^Amazon/.test(p.store) ? `<p class="muted fine">We may earn a commission if you buy through this link.</p>` : ""}` : ""}<button class="btn light full" data-product-do="save" aria-pressed="${p.saved}">${p.saved ? "✓ Saved for later" : "Save for later"}</button>${p.status === "checked" ? `<button class="btn light full" data-product-do="bought">I bought it</button>` : p.status === "purchased" ? `<button class="btn try-on" data-product-do="add">Add it to my wardrobe</button><p class="muted try-note">It isn't counted as yours until you add it.</p>` : `<p class="muted try-note">✓ Added to your wardrobe</p>`}<button class="small-link" data-product-do="remove">Remove from history</button></div></section>
<h2>${twins.length ? `You already own ${twins.length === 1 ? "something similar" : `${twins.length} similar pieces`}` : "Nothing similar in your wardrobe"}</h2>${twins.length ? `<div class="category-grid">${twins.slice(0, 4).map((i) => `<article class="wardrobe-item"><button class="open" data-item="${i.id}">${garment(S, i)}<div class="details"><strong>${esc(i.title)}</strong><small>${esc(i.colour)}</small></div></button></article>`).join("")}</div>` : `<p class="muted">It would bring something new.</p>`}
<h2>How you'd wear it</h2>${preparing(S)}${show.length ? `<p class="muted">With clothes you already own. The new piece is marked.</p><div class="three-col">${show.map((c) => `<article class="outfit-card"><div class="combo-open">${board(S, c.ids.map((id) => id === p.id ? p : S.items.find((i) => i.id === id)).filter(Boolean), p.id)}${badge(c.score)}</div><div class="outfit-content"><div class="tags">${c.occasions.map((o) => `<span>${o}</span>`).join("")}</div><h3>${esc(nameOf(c))}</h3><p class="outfit-names">${esc(byId(S, c.ids).map((i) => i.title).join(" · "))}</p></div></article>`).join("")}</div>` : `<div class="card empty"><h3>We couldn't make a good outfit with it.</h3><p class="muted">Nothing in your wardrobe pairs with it well enough to recommend.</p></div>`}`;
  },
};

// ---------- gaps ----------
/** The ideas that hold up against the real wardrobe, strongest first. */
const measured = (S) => (S.report?.gaps ?? []).map((g) => ({ ...g, ...remember(S, "rank", g.id, () => priority(mine(S), { ...g, id: `gap-${g.id}`, title: g.name, tags: [] })) }))
  .filter((g) => g.combos.length >= 2 && g.goesWith.length >= 2 && g.twins.length < 2 && g.priority >= 45).sort((a, b) => b.priority - a.priority).slice(0, 6);
/** How well one shop product fits the gap and the wardrobe, read from its own title. */
function fits(S, g, x) {
  const said = coloursIn(x.title), piece = { ...g, id: "shop", title: x.title, colour: said[0]?.name ?? g.colour, type: g.type, tags: [] }, w = worth(mine(S), piece), best = w.combos.slice(0, 8);
  const want = coloursIn(g.colour)[0]?.name, words = g.type.toLowerCase().split(/\W+/).filter((t) => t.length > 2).map((t) => t.replace(/s$/, "")), kind = !words.length || words.some((t) => x.title.toLowerCase().includes(t));
  const n = Math.round((best.length ? best.reduce((a, c) => a + c.score, 0) / best.length : 40) * .7 + (said.some((c) => c.name === want) ? 20 : said.length ? 0 : 10) + (kind ? 10 : -15));
  const why = `${said.some((c) => c.name === want) ? `Right colour, and goes` : said.length ? `In ${said[0].name} instead. Goes` : "Goes"} with ${many(w.goesWith.length, "piece")} you own.`;
  return { ...x, fit: Math.max(1, Math.min(99, n)), why };
}
function gapCard(S, g) {
  const shop = S.style.shops[g.id], budget = S.profile.budget, liked = S.wishlist.some((w) => w.name === g.name);
  const best = byId(S, [...new Set(spread(g.combos, 6).flatMap((c) => c.ids))].filter((id) => g.goesWith.includes(id))).slice(0, 5);
  const list = (shop?.products ?? []).filter((x) => !budget || (x.price && x.price <= budget)).map((x) => fits(S, g, x)).filter((x) => x.fit >= 55).sort((a, b) => b.fit - a.fit).slice(0, 4);
  return `<section class="card gap"><div class="gap-main"><div class="row wrap"><div class="tags"><span class="level ${g.level.toLowerCase()}">${g.level} priority</span><span>${esc(g.category)}</span></div><span class="muted">Priority score ${g.priority}/100</span></div><h3>${dot(g.colour)}${esc(g.name)}</h3><p class="muted">${esc(g.style)}</p><p>${esc(g.reason)}</p>
<div class="stats"><div><b>${g.goesWith.length}</b><span>of your pieces go with it</span></div><div><b>${g.accessory ? "" : "+"}${g.combos.length.toLocaleString("en-IN")}</b><span>${g.accessory ? "outfits it can finish" : "possible new outfits"}</span></div></div>
<p class="with">Works well with</p><div class="with-row">${best.map((i) => `<button data-item="${i.id}" title="${esc(i.title)}">${garment(S, i)}</button>`).join("")}</div><button class="btn light" data-wish-gap="${g.id}" ${liked ? "disabled" : ""}>${liked ? "✓ On your wishlist" : "Save to wishlist ♡"}</button></div>
<div class="gap-shop"><h4>Shop for it</h4>${!shop ? `<button class="btn try-on" data-find="${g.id}">Find products</button>` : shop.busy ? `<p class="muted" role="status">${busy("Looking through the shops…")}</p>` : `${shop.error ? `<p class="muted">${esc(shop.error)}</p>` : ""}${list.map((x) => `<article class="buy"><img src="${esc(x.image)}" alt="" loading="lazy" referrerpolicy="no-referrer"><div><strong>${esc(x.title)}</strong><small>${esc([x.brand, x.store].filter(Boolean).join(" · "))}${x.price ? ` · <b>${rupee(x.price)}</b>` : ""}</small><small class="why">${x.fit}% fit. ${esc(x.why)}</small><div class="item-actions"><a class="chip active" href="${esc(shopLink(x.url))}" target="_blank" rel="noopener noreferrer sponsored">Buy at ${esc(x.store)} ↗</a><button class="chip" data-wish-product="${g.id}" data-url="${esc(x.url)}">♡ Wishlist</button></div></div></article>`).join("")}${shop.live && !list.length && !shop.error ? `<p class="muted">Nothing suitable came up${budget ? ` under ${rupee(budget)}` : ""}. Try the shops directly:</p>` : !shop.live && !shop.error ? `<p class="muted">See matching ${esc(g.type.toLowerCase())} at:</p>` : ""}<div class="shop-links">${(shop.links ?? []).map((l) => `<a class="btn light" href="${esc(shopLink(l.url))}" target="_blank" rel="noopener noreferrer sponsored">Search ${esc(l.store)} ↗</a>`).join("")}</div>${shop.paid ? `<p class="muted fine">We may earn a commission if you buy through these links. It never affects the ranking.</p>` : ""}<p class="muted fine">Found one you like? <button class="small-link" data-go="check">Check it before you buy</button></p>`}</div></section>`;
}

// ---------- buying advice ----------
const CALLS = { buy: ["Buy it", "This one earns its place."], consider: ["Consider it", "Useful, but not essential."], skip: ["Skip it", "You can do better than this."] };
const judge = (S, p) => remember(S, "rank", `${p.id}:${p.status}:${p.category}:${p.type}:${p.title}:${p.colour}:${p.pattern}:${p.fabric}:${p.season}:${p.occasion}`, () =>
  // Once it's in the wardrobe, it mustn't be compared with itself.
  verdict(mine(S).filter((i) => p.status !== "added" || i.created_at < p.created_at), p));
/** Written advice is only shown while the numbers it describes are still true. */
const factKey = (p, v) => [v.call, v.total, v.combos.length, v.goesWith.length, v.twins.length, p.type, p.colour].join("/").slice(0, 80);
/** The explanation straight from the numbers, shown until a fuller one is written. */
function plainly(S, p, v) {
  const t = byId(S, v.twins.map((x) => x.id)), own = t.length ? `You already own ${t.length === 1 ? `"${t[0].title}"` : `${t.length} similar pieces`}. ` : "";
  if (!v.combos.length) return `${own}We couldn't pair it with your wardrobe well enough to recommend it.`;
  return `${own}It goes with ${many(v.goesWith.length, "piece")} you own and ${v.accessory ? `could finish ${many(v.combos.length, "outfit")}` : `opens up ${many(v.combos.length, "new outfit")}`}.${v.call === "skip" && !t.length && v.crowd > 5 ? ` But you already have ${v.crowd} pieces doing a similar job.` : ""}`;
}

export const styleModals = {
  combo: (S, c) => {
    const f = facts(c), items = byId(S, full(S, c)), k = esc(c.key), r = c.row;
    return `<div class="detail combo-detail" data-combo-showing="${k}"><div class="combo-open">${board(S, items)}${badge(f.score)}</div><div><div class="tags">${f.occasions.map((o) => `<span>${esc(o)}</span>`).join("")}</div><h2 style="margin:10px 0 6px">${esc(f.title)}</h2><p>${esc(f.style)}</p><h3>The pieces</h3>${dropped(S, r)}${parts(S, items, (i) => `data-combo-drop="${i.id}" data-key="${k}"`, (i) => S.cutouts[i.id] ? `<button class="small-link" data-original="${i.id}" data-key="${k}">${S.cutouts[i.id].use_original ? "Use the cut-out" : "Cut-out looks wrong? Use the photo"}</button>` : "")}</div></div>
<div class="outfit-buttons" style="margin-top:16px">${model(S, c)}<div class="outfit-actions" style="margin-top:10px"><button class="btn primary" data-combo-do="save" data-key="${k}">${r?.saved ? "✓ Saved" : "Save outfit"}</button><button class="btn light" data-combo-do="wear" data-key="${k}">Wear this</button><button class="btn light" data-close>Close</button></div></div>`;
  },
  fix: (p) => {
    const f = (id, label, max = 60) => `<div><label for="f-${id}">${label}</label><input id="f-${id}" maxlength="${max}" value="${esc(p[id])}"></div>`;
    const tick = (id, label, all) => `<fieldset style="border:0;padding:0;margin:0"><legend style="font-size:12px;font-weight:800;margin:12px 0 6px">${label}</legend><div class="checks">${all.map((x) => `<label><input type="checkbox" name="f-${id}" value="${x}" ${p[id].includes(x) ? "checked" : ""}>${x}</label>`).join("")}</div></fieldset>`;
    return `<h2 style="margin-top:0">Correct the details</h2><p class="muted">The verdict updates as soon as you save.</p><form id="fix-form" data-id="${p.id}"><label for="f-title">Name</label><input id="f-title" required maxlength="80" value="${esc(p.title)}"><div class="two-col"><div><label for="f-category">Category</label><select id="f-category">${CATS.map((x) => `<option ${x === p.category ? "selected" : ""}>${x}</option>`).join("")}</select></div>${f("type", "Type")}${f("colour", "Colour")}${f("pattern", "Pattern")}${f("fabric", "Fabric")}${f("brand", "Brand", 80)}<div><label for="f-price">Price (₹)</label><input id="f-price" type="number" min="0" max="10000000" value="${esc(p.price)}"></div></div>${tick("season", "Season", ["Summer", "Monsoon", "Autumn", "Winter", "Spring"])}${tick("occasion", "Occasion", ["Casual", "Office", "Party", "Festive"])}<button class="btn primary full" style="margin-top:18px">Save details</button><button type="button" class="btn light full" data-close style="margin-top:8px">Cancel</button></form>`;
  },
};

// ---------- what the buttons do ----------
export function styleActions({ state, refresh, render, go, toast, modal, closeModal, change, upload, clicks, explain }) {
  const V = () => state().style, $ = (q) => document.querySelector(q);
  const combo = (key) => { const S = state(), c = everything(S).every.find((x) => x.key === key); if (!c) throw new Error("Those clothes have changed. Please refresh the page."); return { ...c, row: rowsOf(S).get(key), name: S.style.named?.get(key) }; };
  /** An engine combination only gets a saved row when someone does something with it. */
  async function keep(key) {
    const S = state(), c = combo(key);
    if (c.row) {
      const want = full(S, c);
      return want.join() === c.row.item_ids.join() ? c.row : await change("outfits", c.row.id, { item_ids: want });
    }
    const f = facts(c), row = ok(await sb.from("outfits").insert({ batch: crypto.randomUUID(), kind: "combo", title: f.title, reason: f.style, occasion: f.occasions[0], occasions: f.occasions, item_ids: full(S, c), score: f.score }).select().single());
    S.outfits.push(row);
    return row;
  }

  // ----- pictures -----
  const kindOf = (i) => { const r = read(i); return r.slot === "shoes" ? "pair" : r.slot === "bottom" && !/skirt/i.test(i.type) ? "legs" : r.slot === "extra" ? "small" : ""; };
  const failed = new Set();
  let running = null;
  /** Lifts every garment that hasn't been done yet, starting with the ones on screen. */
  async function prepare() {
    const S = state(), uid = S.uid;
    if (running === uid || !uid || !able()) return;
    const left = () => mine(S).filter((i) => !S.cutouts[i.id] && !failed.has(i.id) && S.photos.some((p) => p.id === i.photo_id)), doing = new Set();
    const all = left().length;
    if (!all) return;
    running = uid;
    let done = 0, wrong = 0;
    S.style.preparing = { done, all };
    refresh();
    const live = () => state().uid === uid && running === uid;
    await Promise.all(Array.from({ length: atOnce }, async () => {
      while (live() && wrong < 3) {
        const shown = new Set(S.screen === "combos" ? S.style.page.slice(0, S.style.count).flatMap((k) => k.split("|")) : S.screen === "product" ? spread(judge(S, S.products.find((p) => p.id === S.style.product) ?? { type: "" }).combos ?? [], 6).flatMap((c) => c.ids) : []);
        const todo = left().filter((i) => !doing.has(i.id)), i = todo.find((x) => shown.has(x.id)) ?? todo[0];
        if (!i) return;
        doing.add(i.id);
        try {
          const r = await lift(await picture(S.urls[i.photo_id]), i.box, kindOf(i)), path = `${uid}/item-${i.id}`;
          if (!live()) return;
          await saveGarment(path, r.blob);
          const row = ok(await sb.from("cutouts").upsert({ item_id: i.id, path, width: r.width, height: r.height, clean: r.clean }).select().single());
          if (!live()) return;
          S.urls[`cut-${i.id}`] = URL.createObjectURL(r.blob);
          S.cutouts[i.id] = row;
          wrong = 0;
        } catch (e) { console.error(e); failed.add(i.id); wrong++; }
        S.style.preparing = { done: ++done, all: Math.max(all, done) };
        if (["combos", "gaps", "product", "check"].includes(S.screen)) refresh();
      }
    }));
    if (running === uid) running = null;
    S.style.preparing = null;
    rest();
    if (state().uid === uid) refresh();
  }

  // ----- combinations -----
  /** Asks for a stylist's notes on the outfits being looked at. Each is saved, so it's only asked for once. */
  async function notes() {
    const S = state(), v = S.style;
    if (v.noting || v.notesOff || S.screen !== "combos" || !plenty(S)) return;
    const rows = rowsOf(S), asked = page(S).list.filter((c) => !rows.has(c.key)).slice(0, PAGE);
    if (!asked.length) return;
    v.noting = true;
    render();
    try {
      const { outfits } = await run("stylist", { task: "combos", combos: asked.map((c) => ({ ids: full(S, c), score: c.score })) });
      const now = rowsOf(S);
      for (const o of outfits) if (!now.has(coreOf(S, o))) S.outfits.push(o);
    } catch (e) { console.error(e); v.notesOff = true; }        // the outfits still stand on their own without notes
    v.noting = false;
    if (state() === S) refresh();
  }

  // ----- shopping -----
  async function find(id) {
    const S = state(), shops = S.style.shops;
    if (shops[id]) return;
    shops[id] = { busy: true };
    refresh();
    try { shops[id] = await run("shop", { gap_id: id }); } catch (e) { shops[id] = { error: explain(e), products: [], links: [] }; }
    if (state() === S) refresh();
  }
  const findBest = () => { for (const g of measured(state()).filter((x) => x.level === "High").slice(0, 3)) void find(g.id); };
  /** Asks for the verdict to be put into words, then keeps it with the product. */
  async function write(p) {
    const S = state(), v = judge(S, p), key = factKey(p, v);
    if (p.advice?.key === key || S.style.writing) return;
    S.style.writing = p.id;
    refresh();
    try {
      const { advice } = await run("stylist", { task: "advice", product_id: p.id, facts: { call: v.call, score: v.total, combos: v.combos.length, goes_with: v.goesWith.length, similar: v.twins.length, similar_ids: v.twins.map((t) => t.id), key } });
      p.advice = advice;
    } catch (e) { console.error(e); }                            // the plain explanation stays
    S.style.writing = null;
    if (state() === S) refresh();
  }
  /** One picture of a product, from a file or a shop, all the way to a verdict. */
  async function check(file, about = {}) {
    const S = state(), v = S.style, uid = S.uid;
    v.checking = "Looking at the product…";
    v.error = "";
    render();
    const id = crypto.randomUUID(), path = `${uid}/product-${id}`;
    try {
      const { blob, width, height } = await shrink(file);
      await saveGarment(path, blob);
      let p;
      try { p = await run("check-product", { product_id: id, width, height, url: about.url, title: about.title, brand: about.brand, price: about.price }); }
      catch (e) { await sb.storage.from("garments").remove([path]); throw e; }
      if (state() !== S) return;
      S.urls[`product-${id}`] = URL.createObjectURL(blob);
      v.checking = "Trying it with your wardrobe…";
      if (S.screen === "check") render();
      if (able()) try {
        const r = await lift(await picture(S.urls[`product-${id}`]), p.box, kindOf(p));
        await saveGarment(`${uid}/cut-${id}`, r.blob);
        p = ok(await sb.from("products").update({ cut_width: r.width, cut_height: r.height, clean: r.clean }).eq("id", id).select().single());
        S.urls[`cut-${id}`] = URL.createObjectURL(r.blob);
      } catch (e) { console.error(e); }                          // the original picture is shown instead
      if (state() !== S) return;
      S.products.unshift(p);
      Object.assign(v, { need: null, link: "", product: id });
      const here = S.screen === "check";
      v.checking = "";
      if (here) go("product"); else toast(`Your verdict on "${p.title}" is ready.`);
      void write(p);
    } catch (e) { console.error(e); v.error = explain(e); } finally { v.checking = ""; if (state() === S && S.screen === "check") render(); }
  }
  const asFile = (data) => { const [head, body] = data.split(","), bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0)); return new File([bytes], "product", { type: head.match(/data:([^;]+)/)[1] }); };

  Object.assign(clicks, {
    occasion: (v) => { Object.assign(V(), { occasion: v, count: PAGE }); render(); void notes(); },
    history: (v) => { V().history = v; render(); },
    combo: (v) => modal(styleModals.combo(state(), combo(v)), true),
    comboDo: async (what, b) => {
      const S = state(), row = await keep(b.dataset.key), open = Boolean($("#modal-root").innerHTML);
      if (what === "look") return clicks.look(row.id);
      if (what === "down") return clicks.down(row.id);
      await clicks[what](row.id);
      render();
      if (open && what === "save") modal(styleModals.combo(S, combo(b.dataset.key)), true);
    },
    comboDrop: async (v, b) => { const row = await keep(b.dataset.key); b.dataset.outfit = row.id; await clicks.drop(v, b); },
    original: async (v, b) => {
      const S = state(), c = S.cutouts[v];
      S.cutouts[v] = ok(await sb.from("cutouts").update({ use_original: !c.use_original }).eq("item_id", v).select().single());
      render();
      modal(styleModals.combo(S, combo(b.dataset.key)), true);
    },
    find: (v) => find(v),
    wishGap: async (v) => {
      const S = state(), g = S.report.gaps.find((x) => x.id === v);
      if (!S.wishlist.some((w) => w.name === g.name)) S.wishlist.push(ok(await sb.from("wishlist").insert({ name: g.name, reason: g.reason.slice(0, 300) }).select().single()));
      render();
      toast(`${g.name} is on your wishlist.`);
    },
    wishProduct: async (v, b) => {
      const S = state(), x = S.style.shops[v]?.products.find((p) => p.url === b.dataset.url), name = x.title.slice(0, 80);
      if (!S.wishlist.some((w) => w.name === name)) S.wishlist.push(ok(await sb.from("wishlist").insert({ name, reason: `For your ${S.report.gaps.find((g) => g.id === v).name}, from ${x.store}`.slice(0, 300), url: x.url, image_url: x.image, price: x.price }).select().single()));
      toast("Saved to your wishlist.");
    },
    product: (v) => { V().product = v; go("product"); },
    productDo: async (what) => {
      const S = state(), p = S.products.find((x) => x.id === S.style.product);
      if (what === "save") { await change("products", p.id, { saved: !p.saved }); render(); toast(p.saved ? "Saved for later." : "Removed from saved."); }
      if (what === "bought") { await change("products", p.id, { status: "purchased" }); render(); toast("Nice. Add it to your wardrobe when you're ready."); }
      if (what === "remove") {
        if (!confirm("Remove this product from your history?")) return;
        ok(await sb.from("products").delete().eq("id", p.id));
        await sb.storage.from("garments").remove([`${S.uid}/product-${p.id}`, `${S.uid}/cut-${p.id}`]);
        S.products = S.products.filter((x) => x !== p);
        go("check");
      }
      if (what === "add") {
        // The normal photo upload does the rest, exactly as if they had photographed it themselves.
        const img = await picture(S.urls[`product-${p.id}`]), m = .04, c = document.createElement("canvas"), W = img.naturalWidth, H = img.naturalHeight;
        const x = Math.max(0, p.box.x - m) * W, y = Math.max(0, p.box.y - m) * H, w = Math.min(1, p.box.x + p.box.w + m) * W - x, h = Math.min(1, p.box.y + p.box.h + m) * H - y;
        c.width = Math.round(w); c.height = Math.round(h);
        c.getContext("2d").drawImage(img, x, y, w, h, 0, 0, c.width, c.height);
        const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", .92)), before = S.photos.length;
        await upload([new File([blob], `${p.title}.jpg`, { type: "image/jpeg" })]);
        if (S.photos.length === before) return;
        await change("products", p.id, { status: "added" });
        render();
        toast("Added. It will show in your catalogue in a moment.");
      }
    },
    style: async (what) => {
      const S = state(), v = S.style;
      if (what === "more") { v.count += PAGE; render(); void notes(); }
      if (what === "fix") modal(styleModals.fix(S.products.find((x) => x.id === v.product)));
      if (what === "analyse") {
        Object.assign(v, { gapsBusy: true, error: "" });
        render();
        try { S.report = await run("stylist", { task: "gaps" }); v.shops = {}; } catch (e) { console.error(e); v.error = explain(e); }
        v.gapsBusy = false;
        if (state() !== S) return;
        refresh();
        if (S.screen === "gaps") findBest(); else toast("Your wardrobe analysis is ready.");
      }
    },
  });
  const forms = {
    "link-form": async () => {
      const S = state(), v = S.style, url = $("#p-url").value.trim();
      Object.assign(v, { link: url, need: null, error: "" });
      if (!url) throw new Error("Paste a product link first.");
      v.checking = "Opening the link…";
      render();
      let found;
      try { found = await run("check-product", { url: /^https?:\/\//i.test(url) ? url.replace(/^http:/i, "https:") : `https://${url}` }); }
      catch (e) { Object.assign(v, { checking: "", error: explain(e) }); return render(); }
      v.checking = "";
      if (state() !== S) return;
      if (!found.image) { v.need = found; return render(); }
      await check(asFile(found.image), found);
    },
    "fix-form": async (f) => {
      const S = state(), val = (id) => $("#f-" + id).value.trim(), ticks = (id) => [...document.querySelectorAll(`[name=f-${id}]:checked`)].map((x) => x.value);
      if (!val("title")) throw new Error("Please add a name.");
      await change("products", f.dataset.id, { title: val("title"), category: val("category"), type: val("type"), colour: val("colour"), pattern: val("pattern"), fabric: val("fabric"), brand: val("brand"), price: val("price") ? Math.round(Number(val("price"))) : null, season: ticks("season"), occasion: ticks("occasion") });
      closeModal();
      render();
      void write(S.products.find((p) => p.id === f.dataset.id));
    },
  };
  return {
    forms,
    /** The best outfit the rules can make right now, saved so it can be opened, pictured and changed like any other. */
    first: async () => {
      const S = state(), rows = rowsOf(S), over = settled(S), all = everything(S).all.filter((c) => !over.has(c.key) && !(rows.get(c.key)?.score < 50));
      return all.length ? await keep(all[0].key) : null;
    },
    /** Redraws the combination popup after it changes, if one is open. */
    showing: () => { const el = $("#modal-root [data-combo-showing]"); if (el) modal(styleModals.combo(state(), combo(el.dataset.comboShowing)), true); },
    changed: async (e) => {
      const S = state();
      if (e.target.id === "season-filter") { Object.assign(S.style, { season: e.target.value, count: PAGE }); render(); void notes(); }
      if (e.target.id === "budget") { S.profile = ok(await sb.from("profiles").update({ budget: Number(e.target.value) || null }).eq("id", S.uid).select().single()); render(); }
      if (e.target.id === "p-photo" && e.target.files[0]) await check(e.target.files[0], S.style.need ?? {});
    },
    typed: (e) => { if (e.target.id === "p-url") V().link = e.target.value; },
    /** Called on arriving at a screen. */
    arrived: (screen) => {
      if (!["style", "combos", "gaps", "check", "product"].includes(screen)) return;
      V().error = "";
      if (["combos", "gaps", "product"].includes(screen) && mine(state()).length >= NEED) void prepare();
      if (screen === "combos") void notes();
      if (screen === "gaps" && state().report) findBest();
      if (screen === "product") { const p = state().products.find((x) => x.id === V().product); if (p) void write(p); }
    },
  };
}
