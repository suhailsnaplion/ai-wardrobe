// The screens. Each returns HTML; every piece of user or AI text goes through esc().
import { shopLink } from "./api.js?v=20261226e";
import { accessoryKind, ACCESSORIES, clash, readAll, LEAST, read, stock as counted, STYLES, stylesOf } from "./engine.js?v=20261226e";
import { arrange } from "./garments.js?v=20261226e";

export const CATS = ["Shirts and Tops", "Bottoms", "Jackets", "Shoes", "Accessories", "Ethnic Wear", "Other"];
export const SEASONS = ["Summer", "Monsoon", "Autumn", "Winter", "Spring"];
export const OCCASIONS = ["Casual", "Office", "Party", "Festive"];
const COLOURS = { Black: "#111", White: "#fff", Grey: "#888", Navy: "#1c2a4a", Blue: "#2f66c4", "Light blue": "#a9cbee", Green: "#2f7d46", Olive: "#6b6b2e", Beige: "#dcc9a3", Brown: "#6d4526", Maroon: "#6e1a2a", Red: "#c62828", Pink: "#eca0b8", Yellow: "#efc437", Orange: "#e27a27", Purple: "#6c3f96" };
const PREF_COLOURS = ["Pastel", "Bold", "Neutrals", "Earthy", "Monochrome", "Mix it up"];
const PREF_STYLES = ["Casual", "Streetwear", "Minimal", "Classy", "Ethnic", "Party"];
const GENDERS = { Woman: "Women", Man: "Men" };
/** Ready-made searches: what the button says, and what it types. */
const PROMPTS = [["Office day", "A smart but comfortable outfit for a day at the office"], ["Dinner date", "A dinner date, dressed up but still relaxed"], ["Wedding guest", "I'm a guest at a wedding"], ["Brunch with friends", "Brunch with friends, casual and fun"], ["Festival", "A festive family get-together"], ["Party night", "A night out at a party"], ["Travel day", "A long travel day, comfortable but put together"]];
export const gendered = (P) => P.gender in GENDERS;
const REASONS = ["Not my vibe", "Colours don't match", "Too formal", "Too casual", "Wrong for the weather", "Wore it recently", "Doesn't feel comfortable"];
const WISHES = ["Different accessories", "No accessories", "Different shoes", "Softer colours", "Bolder colours", "Dressier", "More relaxed", "Add a layer"];
const BUILDS = ["", "Slim", "Average", "Athletic", "Broad", "Curvy", "Plus size"];
// 4'6" to 6'8", saved in centimetres
const HEIGHTS = Array.from({ length: 27 }, (_, n) => n + 54).map((i) => [Math.round(i * 2.54), `${Math.floor(i / 12)}'${i % 12}" (${Math.round(i * 2.54)} cm)`]);
const stock = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=700&q=85`;
/** Photos asked for at sign-up. Four photos of four different outfits already reach the minimum for making outfits. */
export const TARGET = 4;

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const iso = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const day = (s) => new Date(s + "T12:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

export const mine = (S) => S.items.filter((i) => !i.waiting && !i.duplicate_of);
export const pieces = (S, o) => o.item_ids.map((id) => {
  const i = S.items.find((x) => x.id === id);
  return i?.duplicate_of ? S.items.find((x) => x.id === i.duplicate_of) : i;
}).filter((x, n, all) => x && all.indexOf(x) === n);
export const waitingPhotos = (S) => S.photos.filter((p) => p.me === null && S.items.some((i) => i.photo_id === p.id && i.waiting));
export const doubles = (S) => { const ok = mine(S); return ok.filter((i) => i.possible_duplicate_of && ok.some((x) => x.id === i.possible_duplicate_of)); };

let clip = 0;
/** Shows just the item: a window onto the real photo, so nothing is redrawn. */
export function crop(S, i) {
  // A product being considered has its own picture instead of a wardrobe photo.
  const p = i.photo_id ? S.photos.find((x) => x.id === i.photo_id) : i, url = S.urls[i.photo_id ?? `product-${i.id}`];
  if (!p || !url) return `<svg class="crop" role="img" aria-label="${esc(i.title)}"></svg>`;
  const pad = 0.02, x = Math.max(0, i.box.x - pad), y = Math.max(0, i.box.y - pad);
  let Y = y * p.height, H = (Math.min(1, i.box.y + i.box.h + pad) - y) * p.height;
  const X = x * p.width, W = (Math.min(1, i.box.x + i.box.w + pad) - x) * p.width;
  // A very wide, thin item such as shoes gets a little more of the photo above and below it.
  const tall = Math.min(p.height, Math.max(H, W / 1.5));
  Y = Math.max(0, Math.min(p.height - tall, Y - (tall - H) / 2));
  H = tall;
  const id = `c${++clip}`;
  return `<svg class="crop" role="img" aria-label="${esc(i.title)}" viewBox="${X} ${Y} ${W} ${H}"><clipPath id="${id}"><rect x="${X}" y="${Y}" width="${W}" height="${H}"/></clipPath><image href="${esc(url)}" width="${p.width}" height="${p.height}" clip-path="url(#${id})"/></svg>`;
}
/** The cleaned-up picture of a garment, if it's ready and wanted. */
export const cleaned = (S, i) => {
  const c = i.photo_id ? S.cutouts[i.id] : i.cut_width ? { width: i.cut_width, height: i.cut_height, clean: i.clean } : null, url = S.urls[`cut-${i.id}`];
  return c && !c.use_original && url ? { url, ...c } : null;
};
/** One garment on its own: cleaned up if possible, otherwise a window onto the original photo. */
export const garment = (S, i) => { const c = cleaned(S, i); return c ? `<span class="garment"><img class="${c.clean ? "lifted" : "raw"}" src="${esc(c.url)}" alt="${esc(i.title)}"></span>` : crop(S, i); };
/** A box that holds a picture without being stretched by it. Safari lets tall pictures spill out of a grid otherwise. */
const cell = (html) => `<span class="cell">${html}</span>`;
/** An outfit laid out like a catalogue page. The shared composition used everywhere outfits are shown. */
export function board(S, items, mark) {
  const shapes = items.map((i) => {
    const c = cleaned(S, i), p = i.photo_id ? S.photos.find((x) => x.id === i.photo_id) : i, slot = read(i).slot;
    // Uncut photos are kept a little smaller than cut-outs so their backgrounds don't dominate.
    return { i, c, slot: slot === "none" ? "extra" : slot, w: c?.width ?? (i.box.w + .04) * (p?.width ?? 1), h: c?.height ?? Math.max((i.box.h + .04) * (p?.height ?? 1), (i.box.w + .04) * (p?.width ?? 1) / 1.5) };
  });
  const order = ["layer", "whole", "bottom", "top", "shoes", "extra"];
  return `<div class="flat" role="img" aria-label="${esc(items.map((i) => i.title).join(", "))}">${arrange(shapes.sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot))).map((x) => `<div class="flat-piece ${x.c?.clean ? "lifted" : "raw"} ${x.i.id === mark ? "new" : ""}" style="left:${x.left.toFixed(2)}%;top:${x.top.toFixed(2)}%;width:${x.width.toFixed(2)}%;height:${x.height.toFixed(2)}%">${x.c ? `<img src="${esc(x.c.url)}" alt="">` : crop(S, x.i)}</div>`).join("")}</div>`;
}
/** True when there's a picture of this outfit and it still matches the clothes. */
export const hasLook = (S, o) => Boolean(S.urls[o.id]) && o.look_items?.join() === o.item_ids.join();
const KINDS = { top: ["top", "tops", "Shirts, T-shirts, kurtas"], bottom: ["bottom", "bottoms", "Jeans, trousers, shorts"], layer: ["jacket", "jackets", "Jackets, blazers, overshirts"], shoes: ["pair of shoes", "pairs of shoes", "Sneakers, boots, sandals"] };
const listed = (a) => a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`;
/** Whether there are enough different clothes to make outfits from. */
export const plenty = (S) => counted(S.items).ready;
const minimumText = () => new Set(Object.values(LEAST)).size === 1 ? `at least ${LEAST.top} different ${listed(Object.keys(LEAST).map((k) => KINDS[k][1]))}` : listed(Object.entries(LEAST).map(([k, n]) => `${n} different ${KINDS[k][1]}`));
/** What's still needed before outfits can be made, and which uploads are the same piece again. */
export const minimum = (S, action = true) => {
  const { rows } = counted(S.items), short = rows.filter((r) => r.have < r.need), few = Math.max(1, ...short.map((r) => r.need - r.have)), same = short.flatMap((r) => r.repeats), left = S.photos.filter((p) => ["uploaded", "analysing"].includes(p.status)).length;
  return `<section class="card minimum"><span class="tag">BEFORE WE STYLE YOU</span><h2>Add ${listed(short.map((r) => `${r.need - r.have} more ${KINDS[r.slot][r.need - r.have === 1 ? 0 : 1]}`))}.</h2><p class="muted">Good combinations need variety, so we need ${minimumText()}. ${LEAST.layer ? "" : "Jackets are optional. "}The same piece uploaded again counts once.</p><p class="shortcut">✦ No need to photograph each item: ${few === 1 ? "one photo of you in a new outfit" : `${few} photos of you in ${few} different outfits`} could be enough.</p>
<ul class="stock">${rows.map((r) => `<li class="${r.have >= r.need ? "done" : ""}"><div class="row"><strong>${KINDS[r.slot][1].replace("pairs of ", "").replace(/^./, (c) => c.toUpperCase())}</strong><b>${r.have >= r.need ? "✓ " : ""}${Math.min(r.have, r.need)} of ${r.need}</b></div><div class="progress" aria-hidden="true"><span style="width:${Math.min(100, r.have * 100 / r.need)}%"></span></div><small>${KINDS[r.slot][2]}</small></li>`).join("")}</ul>
${same.length ? `<div class="same" role="status"><strong>${same.length === 1 ? "One piece is" : "Some pieces are"} repeated</strong>${same.map((x) => `<p>We found "${esc(x.title)}" ${x.times} times. These look the same, so they count as 1. Please upload different ones.</p>`).join("")}</div>` : ""}${left ? `<p class="muted" role="status">${busy(`Still reading ${left} ${left === 1 ? "photo" : "photos"}. These numbers will go up as we find more.`)}</p>` : ""}${action ? `<button class="btn primary" data-go="add">Add different clothes →</button>` : ""}</section>`;
};
const chips = (all, on, attr) => all.map((x) => `<button type="button" class="chip ${on.includes(x) ? "active" : ""}" aria-pressed="${on.includes(x)}" ${attr} data-value="${esc(x)}">${esc(x)}</button>`).join("");
export const busy = (text) => `<span class="busy" aria-hidden="true"></span>${text}`;
/** Someone's picture allowance, on the account page. */
const allowance = (S) => {
  const a = S.account;
  if (!a) return "";
  const { limit, used } = a.quota, left = Math.max(0, limit - used);
  return `<section class="card allowance"><div><span class="tag">${esc(a.plan.name.toUpperCase())}</span><h3>${left} of ${limit} model ${limit === 1 ? "picture" : "pictures"} left</h3><p class="muted">You can make ${limit} in any 24 hours. Pictures that don't work never count.</p></div>${a.asked ? `<p class="asked">✓ Upgrade requested</p>` : a.upgrades.length ? `<button class="btn light" data-action="upgrade">Request an upgrade</button>` : ""}</section>`;
};
const when = (t) => { const d = new Date(t); return `${d.toDateString() === new Date().toDateString() ? "today" : "tomorrow"} at ${d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}`; };
const priced = (p) => `<div class="plan"><div><strong>${esc(p.name)}</strong><small>${esc(p.about)}</small></div><b>${esc(p.price)}</b></div>`;
/** Seconds until everything being uploaded and read is done, going by how long this person's photos have taken so far. */
const secondsLeft = (S) => {
  const reading = S.photos.filter((p) => ["uploaded", "analysing"].includes(p.status)).length, all = reading + S.toUpload, { up, read: each } = S.pace;
  if (!all) return 0;
  const spent = S.readAt ? Math.min(each * .9, (Date.now() - S.readAt) / 1000) : 0;
  return Math.max(S.toUpload * up + (S.toUpload ? each : 0), all * each - spent);
};
export const eta = (S) => { const s = secondsLeft(S); return s < 4 ? "Almost done" : s < 55 ? `About ${Math.ceil(s / 5) * 5} seconds left` : s < 90 ? "About a minute left" : `About ${Math.round(s / 60)} minutes left`; };
const isReading = (p) => ["uploaded", "analysing"].includes(p.status);
/** The photos being worked on now, each showing whether it's done. */
const strip = (S) => {
  const done = S.photos.filter((p) => !isReading(p)), recent = new Set(S.jobDone ? done.slice(-S.jobDone) : []);
  const now = S.photos.filter((p) => isReading(p) || recent.has(p)), shown = now.slice(0, 11), rest = now.length - shown.length + S.toUpload;
  const state = (p) => p.status === "done" ? ["ok", "✓", "done"] : p.status === "failed" ? ["bad", "!", "couldn't be read"] : p.status === "analysing" ? ["now", busy(""), "being read"] : ["", "", "waiting"];
  return `<ul class="strip" aria-label="Your photos">${shown.map((p) => { const [kind, mark, said] = state(p); return `<li class="${kind}"><img src="${esc(S.urls[p.id])}" alt="${esc(p.name)}, ${said}">${mark ? `<b aria-hidden="true">${mark}</b>` : ""}</li>`; }).join("")}${rest ? `<li class="rest">+${rest}</li>` : ""}</ul>`;
};
/** How far along the uploading and reading is, and roughly how long is left. */
const reading = (S) => {
  const left = S.photos.filter((p) => ["uploaded", "analysing"].includes(p.status)).length + S.toUpload, all = S.jobDone + left;
  return left ? `<div class="reading" role="status"><div class="row"><strong>${busy(S.toUpload ? "Uploading and reading your photos" : "Finding the clothes in your photos")}</strong><b class="eta" data-eta="photos">${eta(S)}</b></div><div class="progress" role="progressbar" aria-label="Photos done" aria-valuemin="0" aria-valuemax="${all}" aria-valuenow="${S.jobDone}"><span style="width:${Math.max(4, S.jobDone * 100 / all)}%"></span></div>${strip(S)}<p class="muted">${S.jobDone} of ${all} ${all === 1 ? "photo" : "photos"} done.</p>${S.toUpload ? `<p class="leave"><b>Keep this page open while your photos upload.</b> After that you can leave, and we'll carry on without you.</p>` : `<p class="leave"><b>You don't have to wait here.</b> Close this page if you like. We'll carry on, and your clothes will be here when you come back.</p>`}</div>` : "";
};
/** The bar that stays at the top while setting up, so the next step never has to be scrolled to. */
const stepBar = (n, left, right) => `<div class="step-bar">${left}<div class="step-now"><span>Step ${n} of 4</span><div class="progress" aria-hidden="true"><span style="width:${n * 25}%"></span></div></div>${right}</div>`;
const err = (S) => S.error ? `<p class="error" role="alert">${esc(S.error)}</p>` : "";

export const views = {
  setup: () => `<div class="card empty"><h1>Almost there.</h1><p class="lead" style="margin:auto">This site isn't connected to Supabase yet. Add the project URL and publishable key to <b>js/config.js</b>.</p></div>`,

  welcome: () => `<section class="landing">
  <section class="landing-hero" id="top">
    <div class="landing-copy">
      <span class="eyebrow">YOUR CLOSET, WITH A LITTLE MORE MAGIC</span>
      <h1>Get dressed<br>like <em>you<br>mean it.</em></h1>
      <p class="landing-lead">A personal stylist for the clothes you already own. Find fresh combinations, get ready for every plan and make every piece earn its place.</p>
      <div class="landing-actions"><button class="btn primary" data-action="signup">Build my wardrobe <span aria-hidden="true">→</span></button><button class="btn light" data-action="login">I already have an account</button></div>
      <div class="landing-proof"><span aria-hidden="true">✦</span> Your clothes. Your taste. Your kind of style.</div>
    </div>
    <div class="showcase-wrap">
      <div class="hero-sunburst" aria-hidden="true">✳</div>
      <div class="landing-showcase">
        <div class="showcase-topline"><span>THE DAILY STYLE EDIT</span><span>01 / 03</span></div>
        <div class="showcase-main">
          <div class="showcase-image"><img src="img/shoe.avif" alt="Brown leather lace-up shoes" width="700" height="394"><div class="image-stamp">YOUR STYLE<br>STARTS HERE ✳</div></div>
          <div class="showcase-side">
            <div class="showcase-product"><img src="img/shirt.avif" alt="White shirt with a dotted tie" width="700" height="560"><span>THE EVERYDAY SHIRT</span></div>
            <div class="showcase-product"><img src="img/pant.avif" alt="Khaki trousers with white sneakers" width="700" height="1050"><span>THE PERFECT PAIR</span></div>
          </div>
        </div>
        <div class="showcase-footer"><span>✧ A better outfit is already in your closet.</span><a href="#why">SCROLL TO EXPLORE ↓</a></div>
      </div>
    </div>
  </section>

  <section class="landing-intro" id="why">
    <div class="intro-kicker">LESS “I HAVE NOTHING TO WEAR”. MORE “THAT’S SO ME”.</div>
    <h2>Your wardrobe has more<br><em>potential than you think.</em></h2>
    <p>We help you see your clothes differently. Instead of buying more, start making smarter combinations with what’s already hanging in your wardrobe.</p>
    <div class="intro-stats"><div><b>01</b><span>Know what you own</span></div><div><b>02</b><span>Find new combinations</span></div><div><b>03</b><span>Get ready with confidence</span></div></div>
  </section>

  <section class="landing-features" id="features">
    <div class="section-top"><div><span class="eyebrow">A WARDROBE THAT WORKS FOR YOU</span><h2>Good style. <em>Less effort.</em></h2></div><p>From the Monday morning rush to that last-minute dinner plan, your next outfit is a few taps away.</p></div>
    <div class="feature-grid">
      <article class="feature-card feature-large"><div class="feature-photo"><img src="${stock("photo-1598033129183-c4f50c736f10")}" alt="A classic white shirt"><span class="feature-number">01</span></div><div class="feature-text"><span class="feature-label">YOUR DIGITAL CLOSET</span><h3>Everything you own, all in one place.</h3><p>Add photos of your clothes, organise them by category and finally get a clear view of your wardrobe.</p></div></article>
      <article class="feature-card"><div class="feature-photo"><img src="${stock("photo-1542291026-7eec264c27ff")}" alt="Sneakers"><span class="feature-number">02</span></div><div class="feature-text"><span class="feature-label">OUTFIT IDEAS</span><h3>Meet your clothes in a new way.</h3><p>Discover combinations you might not have thought of, using pieces you already own.</p></div></article>
      <article class="feature-card"><div class="feature-photo"><img src="${stock("photo-1617137968427-85924c800a22")}" alt="A sharp blue suit"><span class="feature-number">03</span></div><div class="feature-text"><span class="feature-label">FOR EVERY OCCASION</span><h3>From everyday to dressed up.</h3><p>Tell us where you're going and get outfit ideas that suit the moment.</p></div></article>
      <article class="feature-card"><div class="feature-photo"><img src="${stock("photo-1542272604-787c3835535d")}" alt="Denim wardrobe staple"><span class="feature-number">04</span></div><div class="feature-text"><span class="feature-label">SMARTER WARDROBE</span><h3>Make every piece work harder.</h3><p>Spot the gaps, save your favourites and build a wardrobe that feels more like you.</p></div></article>
    </div>
  </section>

  <section class="landing-how" id="how">
    <div class="how-heading"><span class="eyebrow">THREE EASY STEPS</span><h2>From your closet<br>to your <em>next favourite fit.</em></h2><p>No complicated setup. Just your clothes and a fresh point of view.</p></div>
    <div class="how-steps">
      <article><span class="step-count">01</span><div class="step-icon">▧</div><h3>Upload your clothes</h3><p>Take a few photos or upload pictures of the pieces you own. Build your digital wardrobe at your pace.</p></article>
      <article><span class="step-count">02</span><div class="step-icon">✳</div><h3>Tell us your vibe</h3><p>Choose the colours, looks and occasions you love. Your style edit starts to feel personal.</p></article>
      <article><span class="step-count">03</span><div class="step-icon">♡</div><h3>Find your next outfit</h3><p>Explore outfit combinations, save the ones you love and plan what to wear next.</p></article>
    </div>
  </section>

  <section class="landing-occasion" id="occasions">
    <div class="occasion-copy"><span class="eyebrow">WHAT'S THE PLAN?</span><h2>Whatever the occasion,<br><em>there's a look for that.</em></h2><p>Office day, coffee date, wedding invite or a spontaneous weekend away. Get ideas that start with your own wardrobe.</p><button class="btn primary" data-action="signup">Find my kind of style →</button></div>
    <div class="occasion-list"><div><span>☼</span><b>Everyday</b><small>Easy, effortless combinations</small></div><div><span>✦</span><b>Work &amp; meetings</b><small>Put-together without overthinking</small></div><div><span>♡</span><b>Dates &amp; evenings</b><small>A little extra, still you</small></div><div><span>✺</span><b>Festive &amp; ethnic</b><small>Bring your personal touch</small></div><div><span>↗</span><b>Travel &amp; weekends</b><small>Pack smart, look good</small></div></div>
  </section>

  <section class="landing-final">
    <div class="final-orbit">✳</div><span class="eyebrow">YOUR WARDROBE. YOUR RULES.</span><h2>Ready to fall back<br>in love with your clothes?</h2><p>Start with what you have. Discover what you can do with it.</p><button class="btn primary" data-action="signup">Create your free wardrobe →</button><small>No style rules. No pressure. Just better outfit days.</small>
  </section>
  <footer class="landing-footer"><div class="brand modo-brand">modo<span>.</span></div><span>A little more you, every day.</span><a href="#top">Back to top ↑</a></footer>
</section>`,

  auth: (S) => {
    const login = S.authMode === "login";
    return `<section style="max-width:500px;margin:40px auto"><button class="small-link" data-action="welcome">← Back</button><div class="eyebrow">A better wardrobe routine</div><h1>${login ? "Welcome back." : "Make room for more outfits."}</h1><p class="muted">${login ? "Log in to open your digital closet." : "Create your account to start building your digital closet."}</p><form id="auth-form"><label for="auth-email">Email address</label><input id="auth-email" type="email" autocomplete="email" required placeholder="you@example.com" value="${esc(S.email)}"><label for="auth-password">Password</label><input id="auth-password" type="password" autocomplete="${login ? "current-password" : "new-password"}" required minlength="8" placeholder="At least 8 characters">${S.notice ? `<p class="flag" role="status">${esc(S.notice)}</p>` : ""}${err(S)}<button class="btn primary full" style="margin-top:16px">${login ? "Log in" : "Create account"} →</button></form>${login ? `<button class="small-link" data-action="forgot">Forgot password?</button>` : ""}<button class="small-link" data-action="${login ? "signup" : "login"}">${login ? "Create an account" : "I already have an account"}</button></section>`;
  },
  checkEmail: (S) => `<div class="celebrate"><div class="eyebrow">One more step</div><h1>Check your email.</h1><p class="lead" style="margin:0 auto 24px">We sent a link to <b>${esc(S.email)}</b>. Open it in this browser to continue.</p><button class="btn light" data-action="login">Back to log in</button></div>`,
  newPassword: (S) => `<section style="max-width:500px;margin:40px auto"><h1>Choose a new password.</h1><form id="password-form"><label for="new-password">New password</label><input id="new-password" type="password" autocomplete="new-password" required minlength="8" placeholder="At least 8 characters">${err(S)}<button class="btn primary full" style="margin-top:16px">Save password</button></form></section>`,

  onboarding: (S) => {
    const P = S.profile, n = S.photos.length;
    const content = [
      () => `<h1>Let's get to know you.</h1><p class="lead">A few details help us make recommendations that feel like you.</p>${profileFields(S)}`,
      () => `<h1>What's your vibe?</h1><p class="lead">Choose a few colours and style directions you naturally gravitate towards.</p>${prefs(P)}${avoidPicker(P, false)}`,
      () => `${addPhotos(S, TARGET)}${n > 0 && n < TARGET ? `<button class="small-link" data-action="next">Add the rest later</button>` : ""}${photoTiles(S)}`,
    ][S.step - 1]();
    return `${stepBar(S.step, `<button class="btn light" data-action="back" ${S.step === 1 ? "disabled" : ""}>Back</button>`, S.step === 3 && n < TARGET ? `<button class="btn light" disabled>Continue →</button>` : `<button class="btn primary" data-action="next">Continue →</button>`)}${err(S)}${content}`;
  },

  closet: (S) => {
    const left = S.photos.filter((p) => ["uploaded", "analysing"].includes(p.status)).length;
    return `${stepBar(4, `<button class="btn light" data-action="more-photos">＋ Photos</button>`, `<button class="btn primary" data-action="celebrate" ${left ? "disabled" : ""}>Looks good →</button>`)}<h1>Check your closet.</h1><p class="lead">We've organised your items into categories. Open any item to edit its details.</p>${reading(S)}${failed(S)}${questions(S)}${CATS.filter((c) => c !== "Other" || mine(S).some((x) => x.category === c)).map((cat) => `<h2>${cat}</h2><div class="category-grid">${mine(S).filter((x) => x.category === cat).map((x) => tile(S, x)).join("") || '<p class="muted">No items in this category yet.</p>'}</div>`).join("")}`;
  },
  celebration: (S) => !plenty(S) ? `<div class="eyebrow">Your catalogue is saved</div><h1>A great start.</h1><p class="lead">A little more variety and we can start making outfits.</p>${minimum(S)}<button class="small-link" data-go="home">Go to Home</button>` : `<div class="celebrate"><div style="font-size:55px" aria-hidden="true">✳</div><div class="eyebrow">A new way to get dressed</div><h1>Your closet is ready.</h1><p class="lead" style="margin:0 auto 24px">Your wardrobe is now a collection of possibilities. We've already put an outfit together for you.</p><button class="btn primary first-cta" data-action="first-look">✦ See Your First Look</button><br><button class="small-link" data-go="home">Skip to Home</button></div>`,

  /** The very first outfit someone sees after setting up. */
  firstLook: (S) => {
    const o = S.outfits.find((x) => x.id === S.first);
    return !o ? `<div class="celebrate"><div class="eyebrow">Your first look</div><h1>Styling you now.</h1><p class="lead" style="margin:0 auto">${busy("Choosing from your clothes…")}</p></div>`
      : `<div class="first-look"><div class="first-head"><div class="eyebrow">Made from your own wardrobe</div><h1>Your first look.</h1><p class="lead">Like it? See it on a model. Not quite right? Tell us what to change.</p></div>${outfit(S, o, "Just for you")}<button class="btn light full" data-go="home">See more outfits →</button></div>`;
  },

  /** Outfits first: search, tomorrow, the days after, then everything else. Weather is one small line. */
  home: (S) => {
    const P = S.profile, W = S.weather, t = W?.[0];
    const plan = [1, 2, 3].map((n) => S.outfits.find((o) => o.kind === "plan" && o.for_date === iso(n) && o.feedback !== "down" && wearable(S, o)));
    const latest = S.outfits.find((o) => o.kind === "plan")?.batch;
    const more = S.outfits.filter((o) => o.batch === latest && !o.for_date && o.feedback !== "down" && wearable(S, o)).slice(0, 3);
    const enough = plenty(S);
    const planBtn = (label) => `<button class="btn primary" data-action="plan-days" ${S.busy || !enough ? "disabled" : ""}>${S.busy === "plan" ? busy("Styling your days…") : label}</button>`;
    const hero = plan[0]
      ? `<section class="tomorrow-card"><div class="tomorrow-copy"><span class="tag">TOMORROW'S FIT</span><h2>${esc(plan[0].title)}</h2><p class="muted">${esc(plan[0].reason)}</p><div class="look-meta"><span>✦ Built from your wardrobe</span>${W ? `<span>${W[1].icon} ${W[1].lo} to ${W[1].hi}°C</span>` : ""}</div><div class="hero-actions"><button class="btn primary" data-open="${plan[0].batch}">See your outfit ideas <span aria-hidden="true">→</span></button>${tryOn(S, plan[0])}</div>${feedback(plan[0])}${worn(S, plan[0])}</div>${hasLook(S, plan[0]) && !S.dressing.includes(plan[0].id) ? `<div class="hero-look">${outfitMedia(S, plan[0])}</div>` : `<div class="look-board">${pieces(S, plan[0]).slice(0, 4).map((i) => `<div class="look-piece">${garment(S, i)}<strong>${esc(i.title)}</strong><small>${esc(i.colour)}</small></div>`).join("")}<div class="look-board-note">A fresh combination<br><b>from pieces you own</b></div></div>`}</section>`
      : enough ? `<section class="tomorrow-card" style="grid-template-columns:1fr"><div class="tomorrow-copy"><span class="tag">TOMORROW'S FIT</span><h2>${S.busy === "plan" ? "We're planning your next 3 days." : "Let's plan your next 3 days."}</h2><p class="muted">We'll match your clothes to the weather and skip what you've worn lately.</p>${planBtn("Plan my outfits →")}</div></section>` : "";
    const today = `<p class="today">${day(iso())}${t ? ` <span aria-hidden="true">·</span> <span aria-hidden="true">${t.icon}</span> ${t.hi}°C ${esc(P.city)}` : ""}</p>`;
    const search = enough ? `<section class="finder" aria-label="Find an outfit">${today}<h1>What are you dressing for, ${esc(P.name)}?</h1><div class="finder-box"><textarea id="plans" rows="2" maxlength="500" enterkeyhint="search" aria-label="What are you dressing for?" placeholder="e.g. Dinner with friends, nice but not too formal">${esc(S.draft)}</textarea><button class="btn primary" data-action="style-plans" ${S.busy ? "disabled" : ""}>${S.busy === "occasion" ? busy("Finding the fit…") : "Find my outfit"}</button></div><div class="prompts" role="group" aria-label="Ideas to try">${PROMPTS.map(([label, text]) => `<button class="chip" data-plan="${esc(text)}">${label}</button>`).join("")}</div></section>`
      : `<section class="finder">${today}<h1>Welcome, ${esc(P.name)}.</h1></section>`;
    return `${search}
${gendered(P) ? "" : `<div class="ask"><div><strong>Tell us your gender</strong><p class="muted" style="margin:4px 0 0">It helps us pair clothes the right way for you.</p></div><button class="btn primary" data-go="profile">Choose</button></div>`}
${P.first_look_seen || !enough || waitingPhotos(S).length || S.photos.some((p) => ["uploaded", "analysing"].includes(p.status)) ? "" : `<section class="first-banner"><div><span class="tag">YOUR CLOSET IS READY</span><h2>Your first look is waiting.</h2><p>We've put an outfit together from your own clothes.</p></div><button class="btn primary first-cta" data-action="first-look">✦ See Your First Look</button></section>`}
${failed(S)}${questions(S)}${reading(S)}${enough ? "" : minimum(S)}${hero}
${plan.some(Boolean) ? `<div class="section-heading"><div><h2>Coming up</h2><p class="muted">Your next outfits, planned ahead.</p></div>${planBtn("Refresh plan")}</div><div class="three-col forecast-grid">${plan.map((o, n) => !n ? "" : `<article class="forecast-card ${n === 2 ? "featured" : ""} ${o ? "opens" : ""}"><div class="forecast-head"><span class="tag">${esc((o?.occasion || "Style plan").toUpperCase())}</span><span>${W ? `${W[n + 1].icon} ${W[n + 1].hi}°` : ""}</span></div><strong>${day(iso(n + 1))}</strong>${o ? `${outfitMedia(S, o)}<h3>${esc(o.title)}</h3><p class="muted">${esc(o.reason)}</p>${worn(S, o)}${lost(S, o)}<div class="outfit-buttons">${tryOn(S, o)}<button class="text-action stretch" data-show="${o.id}" aria-label="See the outfit ${esc(o.title)}">See all ${pieces(S, o).length} pieces →</button></div>` : `<p class="muted" style="margin-top:12px">Nothing planned yet. Refresh the plan to fill this day.</p>`}</article>`).join("")}</div>` : ""}
${plan.some(Boolean) || !enough ? "" : views.preview(S)}
${more.length ? `<div class="section-heading"><div><h2>More ways to wear it</h2><p class="muted">Small changes. New combinations.</p></div><button class="text-action" data-go="wardrobe">Explore catalogue →</button></div><div class="three-col">${more.map((o) => `<article class="mini-outfit opens"><div class="mini-outfit-image">${pieces(S, o).slice(0, 4).map((i) => cell(crop(S, i))).join("")}</div><div><span class="tag">OUTFIT IDEA</span><h3>${esc(o.title)}</h3><p class="muted">${esc(o.reason)}</p><button class="text-action stretch" data-show="${o.id}" aria-label="See the outfit ${esc(o.title)}">See outfit →</button></div></article>`).join("")}</div>` : ""}
${enough ? views.insights(S) : ""}`;
  },

  wardrobe: (S) => {
    const q = S.search.toLowerCase().trim(), all = mine(S);
    const list = all.filter((x) => (S.category === "All" || x.category === S.category) &&
      (!q || [x.title, x.description, x.colour, x.type, x.pattern, x.fabric, ...x.tags, ...x.occasion, ...x.season].join(" ").toLowerCase().includes(q)));
    const cats = ["All", ...CATS.filter((c) => all.some((x) => x.category === c))];
    return `<div class="row"><div><div class="eyebrow">Your collection · ${all.length} ${all.length === 1 ? "piece" : "pieces"}</div><h1>My catalogue.</h1></div><button class="btn primary" data-go="add">＋ Add photos</button></div>${questions(S)}<input id="wardrobe-search" type="search" aria-label="Search your catalogue" placeholder="Search by name, colour, tag or occasion..." value="${esc(S.search)}"><div class="chips">${cats.map((x) => `<button class="chip ${S.category === x ? "active" : ""}" aria-pressed="${S.category === x}" data-category="${x}">${x}</button>`).join("")}</div>${list.length ? `<div class="category-grid">${list.map((x) => tile(S, x)).join("")}</div>` : `<div class="empty"><h3>${all.length ? "No matching pieces" : "Nothing here yet"}</h3><p class="muted">${all.length ? "Try a different search or category." : "Add photos and we'll build your catalogue."}</p></div>`}`;
  },

  results: (S) => {
    const list = S.outfits.filter((o) => o.batch === S.batch).sort((a, b) => (a.for_date ?? "9").localeCompare(b.for_date ?? "9")), first = list[0];
    if (!first) return `<div class="card empty"><h3>These outfits are no longer available.</h3><button class="btn light" data-go="home">Back home</button></div>`;
    return `<div class="eyebrow">${first.kind === "plan" ? "Your style plan" : "Your occasion edit"}</div><h1>${list.length} ${list.length === 1 ? "way" : "ways"} to wear it.</h1><p class="lead">${first.request ? `For: “${esc(first.request)}” ` : ""}Every suggestion uses pieces from your closet.</p>${S.note ? `<p class="flag">${esc(S.note)}</p>` : ""}<div class="three-col">${list.map((o, i) => outfit(S, o, `${i + 1} / ${list.length}`)).join("")}</div>`;
  },

  add: (S) => `${addPhotos(S)}${err(S)}${S.photos.length ? `<div class="section-heading"><h2>Your photos</h2><button class="text-action" data-go="wardrobe">See my catalogue →</button></div>` : ""}${photoTiles(S)}${plenty(S) ? "" : minimum(S, false)}`,

  saved: (S) => {
    const s = S.outfits.filter((o) => o.saved);
    return `<div class="eyebrow">Your personal collection</div><h1>Saved for later.</h1><h2>Saved outfits · ${s.length}</h2>${s.length ? `<div class="three-col">${s.map((o) => outfit(S, o, "")).join("")}</div>` : `<div class="card empty"><div class="symbol" aria-hidden="true">♡</div><h3>Your saved outfits will live here.</h3><p class="muted">Tap Save on any outfit you want to keep.</p><button class="btn light" data-go="home">Explore outfits</button></div>`}<h2>Wishlist · ${S.wishlist.length}</h2>${S.wishlist.map((w) => `<div class="card row wish">${w.image_url ? `<img src="${esc(w.image_url)}" alt="" referrerpolicy="no-referrer">` : ""}<div class="wish-copy"><strong>${esc(w.name)}</strong><p class="muted">${w.price ? `₹${w.price.toLocaleString("en-IN")} · ` : ""}${esc(w.reason) || "Not in your wardrobe"}</p></div>${w.url ? `<a class="chip" href="${esc(shopLink(w.url))}" target="_blank" rel="noopener noreferrer sponsored">View product</a>` : ""}<button class="chip" data-remove-wish="${w.id}">Remove</button></div>`).join("") || '<p class="muted">No wishlist items yet.</p>'}`;
  },

  profile: (S) => `<div class="eyebrow">Your account</div><h1>Account settings.</h1><section class="card">${profileFields(S)}${prefs(S.profile)}${avoidPicker(S.profile)}${err(S)}<button class="btn primary" data-action="save-profile">Save changes</button></section>${learnt(S)}${allowance(S)}<h2>Account controls</h2><button class="btn light" data-action="logout">Log out</button> <button class="btn danger" data-action="delete-account">Delete account and photos</button>`,
};

const profileFields = (S) => {
  const P = S.profile;
  return `<div class="two-col"><div><label for="name">Name</label><input id="name" autocomplete="given-name" maxlength="60" value="${esc(P.name)}"></div><div><label for="email">Email</label><input id="email" disabled value="${esc(S.email)}"></div><div><label for="age">Age (optional)</label><input id="age" type="number" min="13" max="100" value="${esc(P.age)}"></div><fieldset class="gender"><legend>Gender (required)</legend><div>${Object.entries(GENDERS).map(([v, label]) => `<label><input type="radio" name="gender" value="${v}" required ${v === P.gender ? "checked" : ""}><span>${label}</span></label>`).join("")}</div></fieldset><div><label for="height">Height (optional)</label><select id="height"><option value="">Prefer not to say</option>${HEIGHTS.map(([cm, text]) => `<option value="${cm}" ${cm === P.height_cm ? "selected" : ""}>${esc(text)}</option>`).join("")}</select></div><div><label for="build">Build (optional)</label><select id="build">${BUILDS.map((x) => `<option value="${x}" ${x === P.build ? "selected" : ""}>${x || "Prefer not to say"}</option>`).join("")}</select></div></div><p class="muted" style="font-size:13px;margin:8px 0 0">Gender decides which styling rules we follow. With height and build, it also shapes the dummy model.</p><label for="city">City</label><input id="city" maxlength="80" value="${esc(P.city)}" placeholder="Enter your city, for the weather">`;
};
const prefs = (P) => `<h3 style="margin-top:20px">Colours</h3><div class="chips">${chips(PREF_COLOURS, P.colours, 'data-toggle="colours"')}</div><h3>Style</h3><div class="chips">${chips(PREF_STYLES, P.styles, 'data-toggle="styles"')}</div>`;

const shortKind = (k) => k.toLowerCase();
/** Accessories to leave out. Kept in the profile and followed by every suggestion.
    Setting up only asks for a tap. Naming others, and skipping one only in some styles, wait in Account settings. */
export const avoidPicker = (P, full = true) => {
  const own = P.avoid.filter((a) => !ACCESSORIES.includes(a.what)).map((a) => a.what);
  return `<section id="avoid" class="avoid" aria-label="Accessories to skip"><h3>Accessories you don't want <small>(optional)</small></h3><p class="muted">Tap anything we should leave out of your outfits.${full ? "" : " You can change this any time in Account settings."}</p><div class="chips">${[...ACCESSORIES, ...own].map((k) => { const on = P.avoid.some((a) => a.what === k); return `<button type="button" class="chip ${on ? "active" : ""}" aria-pressed="${on}" data-avoid="${esc(k)}">${on ? "✕ " : ""}${esc(k)}</button>`; }).join("")}</div>${full ? `
<div class="avoid-own"><input id="avoid-own" maxlength="30" aria-label="Another accessory to skip" placeholder="Something else, e.g. brooch"><button type="button" class="btn light" data-avoid-add="1">Add</button></div>
${P.avoid.map((a) => `<div class="avoid-row"><strong>Skip ${esc(shortKind(a.what))} in</strong><div class="chips"><button type="button" class="chip ${a.styles.length ? "" : "active"}" aria-pressed="${!a.styles.length}" data-avoid-style="" data-what="${esc(a.what)}">Every outfit</button>${STYLES.map((s) => `<button type="button" class="chip ${a.styles.includes(s) ? "active" : ""}" aria-pressed="${a.styles.includes(s)}" data-avoid-style="${s}" data-what="${esc(a.what)}">${s}</button>`).join("")}</div></div>`).join("")}` : ""}</section>`;
};

// What our system finds in the sample photo: a name and where it is in the picture (x, y, width, height).
const SAMPLE = [["Blazer", 0, 84, 196, 250], ["Shirt", 52, 90, 62, 84], ["Trousers", 40, 268, 140, 312], ["Shoes", 70, 520, 92, 110], ["Belt", 66, 256, 74, 34], ["Watch", 138, 250, 34, 34]];
/** The one place photos are added. Before: one main button, with samples right below it. Once photos are in,
    their progress leads and adding more steps back, so the page has one obvious next step. `target` is how many setting up needs. */
const uploader = (S, target) => {
  const n = S.photos.length, need = Math.max(0, target - n), working = Boolean(S.uploading) || S.toUpload > 0 || S.photos.some(isReading), quiet = working || (target > 0 && !need);
  const many = need === 1 ? "photo" : "photos";
  const [title, text] = target && !need ? ["That's enough to begin.", working ? "Tap Continue. We'll keep reading while you go on." : "Tap Continue to see what we found."]
    : working ? ["Got your photos.", need ? `${need} more ${many} to go. Pick different outfits if you can.` : "Your clothes will appear in your catalogue as we find them."]
    : target && n ? [`${need} more ${many} to go.`, "Pick different outfits, so we have more to mix and match."]
    : [target ? `Add ${target} outfit photos.` : "Add your clothes.", "Use photos of you wearing your clothes. We'll find every piece."];
  const label = S.uploading ? busy(`Uploading ${S.uploading}`) : quiet ? (need ? `Add ${need} more ${many}` : "＋ Add more photos") : "Choose photos";
  return `<section class="uploader ${quiet ? "quiet" : ""}" aria-label="Add photos"><div class="up-main"><h1>${title}</h1><p>${text}</p>${reading(S)}
<input type="file" id="files" accept="image/jpeg,image/png,image/webp" multiple ${S.uploading ? "disabled" : ""}><label for="files" class="btn ${quiet ? "light" : "primary"} up-go ${S.uploading ? "off" : ""}">${label}</label>${quiet ? "" : `<p class="up-hint"><span class="up-drop">Or drop them here. </span>You can pick several at once.</p>`}</div>
${quiet ? "" : `<div class="up-sample"><h2>Either kind of photo works</h2><div class="up-kinds"><figure><span class="sample-tag">Sample</span><img src="img/style-man.webp" width="218" height="630" alt="Sample: a man standing in a full outfit, from head to shoes"><figcaption><strong>A photo of you</strong>Head to shoes, in good light.</figcaption></figure><figure><span class="sample-tag">Sample</span><img src="img/style-tee.webp" width="371" height="536" alt="Sample: one T-shirt on a hanger"><figcaption><strong>One item by itself</strong>Hung up or laid flat.</figcaption></figure></div>
<div class="up-found"><p>From the first photo, we find ${SAMPLE.length} pieces:</p><ul>${SAMPLE.map(([name, ...box]) => `<li><svg viewBox="${box.join(" ")}" aria-hidden="true"><image href="img/style-man.webp" width="218" height="630"/></svg><span>${name}</span></li>`).join("")}</ul></div>
<ul class="up-tips"><li>Old photos from your gallery work</li><li>With someone else? We'll ask which clothes are yours</li></ul></div>
<p class="up-private">JPG, PNG or WebP. Your photos are stored privately, and our system reads them to describe your clothes.</p>`}</section>`;
};
/** The upload box first, so the button and samples are always in sight, then any question about the photos. */
const addPhotos = (S, target = 0) => uploader(S, target) + questions(S);

const photoTiles = (S) => S.photos.length ? `<div class="category-grid" style="margin-top:15px">${[...S.photos].reverse().map((p) => {
  const n = S.items.filter((i) => i.photo_id === p.id).length;
  const status = { uploaded: "In the queue", analysing: busy("Finding your clothes…"), done: n ? `${n} ${n === 1 ? "item" : "items"} found` : "No clothes found. Try a clearer photo.", failed: esc(p.error) }[p.status];
  return `<article class="wardrobe-item photo-tile"><img src="${esc(S.urls[p.id])}" alt="${esc(p.name)}" loading="lazy"><div class="details"><strong>${esc(p.name)}</strong><small>${status}</small><div class="item-actions">${p.status === "failed" ? `<button class="chip" data-retry="${p.id}">Try again</button>` : ""}<button class="chip" data-remove-photo="${p.id}" ${p.status === "analysing" ? "disabled" : ""}>Remove</button></div></div></article>`;
}).join("")}</div>` : "";

const failed = (S) => {
  const n = S.photos.filter((p) => p.status === "failed").length;
  return n ? `<div class="ask"><div><strong>${n} ${n === 1 ? "photo" : "photos"} couldn't be read</strong><p class="muted" style="margin:4px 0 0">${esc(S.photos.find((p) => p.status === "failed").error)}</p></div><button class="btn light" data-action="retry-all">Try again</button></div>` : "";
};
const questions = (S) => waitingPhotos(S).slice(0, 1).map((p) => `<div class="ask"><div><strong>Which one is you?</strong><p class="muted" style="margin:4px 0 0">There's more than one person in a photo. We've sorted the clothes by person, so just pick yours.</p></div><button class="btn light" data-who="${p.id}">Choose</button></div>`).join("") +
  doubles(S).slice(0, 1).map((i) => `<div class="ask"><div><strong>Same fit alert!</strong><p class="muted" style="margin:4px 0 0">"${esc(i.title)}" might already be in your catalogue.</p></div><button class="btn light" data-double="${i.id}">Compare</button></div>`).join("");

const flags = (i) => (i.partly_hidden ? `<span class="flag">Partly hidden</span>` : "") + (i.unsure_fields.length ? `<span class="flag">Check ${esc(i.unsure_fields.join(", "))}</span>` : "");
const tile = (S, x) => `<article class="wardrobe-item"><button class="open" data-item="${x.id}">${crop(S, x)}<div class="details" style="padding-bottom:0"><strong>${esc(x.title)}</strong><small>${esc([x.colour, x.type].filter(Boolean).join(" · "))}</small><p class="item-desc">${esc(x.description)}</p><div class="tags">${x.tags.slice(0, 4).map((t) => `<span>${esc(t)}</span>`).join("")}</div>${flags(x)}</div></button><div class="details" style="padding-top:0"><div class="item-actions"><button class="chip" data-edit="${x.id}">Edit</button><button class="chip" data-delete="${x.id}">Delete</button></div></div></article>`;

const feedback = (o) => `<div class="feedback"><button data-up="${o.id}" aria-pressed="${o.feedback === "up"}">${o.feedback === "up" ? "♥ Liked" : "♡ Like"}</button><button data-down="${o.id}">✎ Change it</button></div>`;
/** What's in an outfit, by name. Each accessory has its own ✕, so it can go without opening anything. */
export const wornLine = (S, items, drop) => {
  const extras = items.filter((i) => read(i).slot === "extra");
  return `<p class="outfit-names">${esc(items.filter((i) => !extras.includes(i)).map((i) => i.title).join(" · "))}</p>${extras.length ? `<div class="worn-extras" role="group" aria-label="Accessories">${extras.map((i) => `<button class="extra-chip" ${drop(i)} aria-label="Remove ${esc(i.title)} from this outfit">${esc(i.title)} <b aria-hidden="true">✕</b></button>`).join("")}</div>` : ""}`;
};
const worn = (S, o) => wornLine(S, pieces(S, o), (i) => `data-drop="${i.id}" data-outfit="${o.id}"`) + dropped(S, o);
/** Whether an outfit still follows the dressing rules. Ones made before a rule existed may not. */
export const wearable = (S, o) => { const all = new Map(readAll(mine(S)).map((x) => [x.id, x])); return o.saved || o.revised_at || hasLook(S, o) || !clash(pieces(S, o).map((i) => all.get(i.id)).filter(Boolean)); };
export const names = (S, o) => pieces(S, o).map((i) => i.title).join(" · ");
/** The top of an outfit: its pieces, or the model picture with the pieces beside it. Always the same height. */
export const outfitMedia = (S, o) => {
  const own = pieces(S, o), crops = own.slice(0, 6).map((i) => cell(garment(S, i))).join(""), ready = own.length && own.every((i) => cleaned(S, i));
  return hasLook(S, o) && !S.dressing.includes(o.id)
    ? `<div class="outfit-media"><button class="look-photo" data-look="${o.id}" aria-label="Enlarge the picture of ${esc(o.title)} on a model"><img src="${esc(S.urls[o.id])}" alt="A dummy model wearing ${esc(names(S, o))}"><span>AI picture</span></button><div class="outfit-side">${crops}</div></div>`
    : `<div class="outfit-media">${ready ? board(S, own) : `<div class="outfit-board">${crops}</div>`}</div>`;
};
/** Roughly how long is left for a model picture, going by how long this person's earlier ones took. */
export const lookEta = (S, id) => { const s = S.pace.look - (Date.now() - (S.lookAt[id] ?? Date.now())) / 1000; return s < 5 ? "Almost ready" : s > 75 ? "About a minute and a half left" : s > 55 ? "About a minute left" : `About ${Math.ceil(s / 5) * 5} seconds left`; };
export const gone = (S, o) => o.item_ids.some((id) => !S.items.some((i) => i.id === id));
export const tryOn = (S, o) => S.dressing.includes(o.id)
  ? `<button class="btn try-on" disabled>${busy("Dressing your model…")}</button><p class="muted try-note" role="status"><b data-eta="${o.id}">${lookEta(S, o.id)}</b>. You can keep browsing, or leave and come back later.</p>`
  : gone(S, o) ? "" : `<button class="btn try-on" data-look="${o.id}">${hasLook(S, o) ? "View on model" : "✦ See it on a model"}</button>`;
const lost = (S, o) => gone(S, o) ? `<span class="flag">A piece of this outfit is no longer in your catalogue.</span>` : "";
export const outfit = (S, o, count) => `<article class="outfit-card">${outfitMedia(S, o)}<div class="outfit-content"><div class="row"><span class="tag">${esc(o.occasion || "Everyday")}</span><span class="muted">${o.for_date ? day(o.for_date) : count}</span></div><h3>${esc(o.title)}</h3><p class="muted">${esc(o.reason)}</p>${worn(S, o)}${lost(S, o)}<div class="outfit-buttons">${tryOn(S, o)}<div class="feedback"><button data-up="${o.id}" aria-pressed="${o.feedback === "up"}">${o.feedback === "up" ? "♥ Liked" : "♡ Like"}</button><button data-down="${o.id}">✎ Change it</button><button data-save="${o.id}" aria-pressed="${o.saved}">${o.saved ? "✓ Saved" : "＋ Save"}</button></div><div class="outfit-actions"><button class="btn primary" data-wear="${o.id}">Wear this</button><button class="btn light" data-swap="${o.id}">Swap an item</button></div><button class="text-action pieces-link" data-show="${o.id}">See all the pieces →</button></div></div></article>`;

/** The pieces of an outfit. Accessories can be taken out one at a time, leaving everything else as it is. */
export const parts = (S, items, drop, more = () => "") => `<div class="parts">${items.map((i) => `<div class="part"><button data-item="${i.id}" aria-label="Open ${esc(i.title)}">${crop(S, i)}</button><div><strong>${esc(i.title)}</strong><small>${esc([i.colour, i.type].filter(Boolean).join(" · "))}</small>${more(i)}</div>${read(i).slot === "extra" ? `<button class="chip drop-piece" ${drop(i)} aria-label="Remove ${esc(i.title)} from this outfit">✕ Remove</button>` : ""}</div>`).join("")}</div>`;
/** What an accessory is called in a preference: its kind, or its own type when it's something unusual. */
export const callIt = (i) => accessoryKind(i) || String(i.type || i.title).slice(0, 30);
export const outfitStyles = (S, o) => stylesOf(pieces(S, o), [...(o.occasions ?? []), o.occasion, o.request]);
/** Shown right after an accessory is removed: undo it, or make it a lasting preference. */
export const dropped = (S, o) => {
  const i = o && S.dropped?.outfit === o.id && S.items.find((x) => x.id === S.dropped.item);
  if (!i) return "";
  const what = callIt(i), rule = S.profile.avoid.find((a) => a.what === what), styles = outfitStyles(S, o).slice(0, 3);
  return `<div class="dropped" role="status"><strong>${esc(i.title)} removed.</strong>${rule && !rule.styles.length ? `<p>We won't suggest ${esc(shortKind(what))} again. You can change this in Account Settings.</p>` : `<p>${rule ? `We'll skip ${esc(shortKind(what))} with ${esc(rule.styles.join(", ").toLowerCase())} outfits.` : `Skip ${esc(shortKind(what))} in future too?`}</p><div class="chips">${styles.filter((s) => !rule?.styles.includes(s)).map((s) => `<button class="chip" data-skip="${s}">Not with ${s.toLowerCase()} outfits</button>`).join("")}<button class="chip" data-skip="">Never suggest them</button></div>`}${rule && (!rule.styles.length || rule.styles.some((s) => outfitStyles(S, o).includes(s))) ? "" : `<button class="small-link" data-put-back="${i.id}">Put it back</button>`}</div>`;
};

/** Shown on an outfit right after it was changed: what we did, and a way back. */
const changed = (S, o) => S.revised?.outfit === o.id ? `<div class="dropped" role="status"><strong>Here's your restyled look.</strong><p>${esc(S.revised.reply)}</p><button class="small-link" data-unrevise="${o.id}">Go back to the earlier one</button></div>` : "";
/** Everything someone has told us about outfits, so they can see it and take any of it back. */
const learnt = (S) => {
  const said = new Map();                                          // the same thing said twice is one line, and goes in one tap
  for (const f of S.feedback) { const t = (f.learned.length ? f.learned : [(f.kind === "skip" ? [...f.reasons, f.note] : f.reasons).filter(Boolean).join(". ")]).filter(Boolean).join("\n"); if (t) said.set(t, [...said.get(t) ?? [], f.id]); }
  const rows = [...said].slice(0, 20);
  return `<h2>What modo. has learned</h2><section class="card learnt">${rows.length ? `<p class="muted">From your feedback on outfits. We use this when we suggest outfits. Model pictures only ever show the clothes in the outfit. Remove anything that's not right.</p><ul>${rows.map(([t, ids]) => `<li><span>${esc(t).replaceAll("\n", "<br>")}</span><button class="chip" data-forget="${ids.join()}" aria-label="Forget: ${esc(t)}">Remove</button></li>`).join("")}</ul>` : `<p class="muted">Nothing yet. Tap “Change it” on any outfit and tell us what you'd prefer.</p>`}</section>`;
};

export const modals = {
  limit: (S, q) => `<div class="limit"><div class="symbol" aria-hidden="true">✦</div><h2>You've reached your daily image-generation limit.</h2><p>${q.limit ? `You've used all ${q.limit} of your available generations in the last 24 hours.` : "Your account can't make pictures at the moment."}</p>${q.next_at ? `<p class="muted">Your next one frees up ${when(q.next_at)}.</p>` : ""}${S.account?.asked ? `<p class="asked">✓ Your upgrade request is with us. We'll contact you soon.</p><button class="btn primary full" data-close>Done</button>` : `<p>Want to create more outfit visuals? Request an account upgrade.</p><button class="btn primary full" data-action="upgrade">Request an upgrade</button><button class="btn light full" data-close>Not now</button>`}</div>`,
  upgrade: (S) => {
    const a = S.account, many = a.upgrades.length > 1;
    return `<h2 style="margin-top:0">Request an upgrade</h2><p class="muted">We'll reply by email with the available plans. Nothing is charged now.</p><div class="plans">${priced({ ...a.plan, about: `${a.quota.limit} pictures in 24 hours` })}${a.upgrades.map((p, n) => many ? `<label class="pick"><input type="radio" name="plan" value="${esc(p.id)}" ${n ? "" : "checked"}>${priced(p)}</label>` : priced(p)).join("")}</div><dl class="facts"><dt>Name</dt><dd>${esc(S.profile.name)}</dd><dt>Email</dt><dd>${esc(S.email)}</dd></dl><form id="upgrade-form"><button class="btn primary full">Send request</button><button type="button" class="btn light full" data-close>Cancel</button></form>`;
  },
  upgraded: () => `<div class="limit"><div class="symbol" aria-hidden="true">✓</div><h2>Request sent.</h2><p>Your upgrade request has been received. We'll contact you with the available plans.</p><button class="btn primary full" data-close>Done</button></div>`,
  /** One planned outfit: every piece, the model picture, and what can be done with it. */
  outfit: (S, o) => `${changed(S, o)}<div class="detail combo-detail" data-showing="${o.id}"><div>${outfitMedia(S, o)}</div><div><span class="tag">${esc(o.occasion || "Everyday")}</span>${o.for_date ? ` <small class="muted">${day(o.for_date)}</small>` : ""}<h2 style="margin:10px 0 6px">${esc(o.title)}</h2><p class="muted">${esc(o.reason)}</p>${lost(S, o)}<h3>The pieces</h3>${dropped(S, o)}${parts(S, pieces(S, o), (i) => `data-drop="${i.id}" data-outfit="${o.id}"`)}</div></div>
<div class="outfit-buttons" style="margin-top:16px">${tryOn(S, o)}<div class="feedback"><button data-up="${o.id}" aria-pressed="${o.feedback === "up"}">${o.feedback === "up" ? "♥ Liked" : "♡ Like"}</button><button data-down="${o.id}">✎ Change it</button><button data-save="${o.id}" aria-pressed="${o.saved}">${o.saved ? "✓ Saved" : "＋ Save"}</button></div><div class="outfit-actions"><button class="btn primary" data-wear="${o.id}">Wear this</button><button class="btn light" data-swap="${o.id}">Swap an item</button><button class="btn light" data-close>Close</button></div></div>`,
  look: (S, o) => `<h2 style="margin-top:0">${esc(o.title)}</h2><img class="look-large" src="${esc(S.urls[o.id])}" alt="A dummy model wearing ${esc(names(S, o))}"><p class="muted">An AI picture on a dummy model. Small details and fit may differ from your real clothes.</p><div class="outfit-actions"><button class="btn primary" data-close>Done</button></div><div class="relook"><label for="look-note">Want it worn differently? <small>(optional)</small></label><input id="look-note" maxlength="200" placeholder="e.g. Tuck the shirt in, roll the sleeves"><button class="btn light full" data-relook="${o.id}">Make a new picture</button><button class="small-link centre" data-down="${o.id}">Swap a piece instead</button></div>`,
  item: (S, i) => {
    const also = S.items.filter((x) => x.duplicate_of === i.id);
    return `<div class="detail"><div>${crop(S, i)}</div><div><span class="tag">${esc(i.category)}</span><h2 style="margin:10px 0 6px">${esc(i.title)}</h2><p class="muted">${esc(i.description)}</p><dl class="facts">${[["Type", i.type], ["Colour", i.colour], ["Pattern", i.pattern], ["Fabric", i.fabric], ["Season", i.season.join(", ")], ["Occasion", i.occasion.join(", ")]].filter((x) => x[1]).map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join("")}</dl><div class="tags">${i.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>${i.partly_hidden ? `<span class="flag">Partly hidden: ${esc(i.hidden_note || "some of it can't be seen")}</span>` : ""}${i.unsure_fields.length ? `<span class="flag">Please check the ${esc(i.unsure_fields.join(", "))}. ${esc(i.unsure_note)}</span>` : ""}${also.map((x) => `<p class="muted">Also matched to "${esc(x.title)}" in another photo. <button class="small-link" data-unmatch="${x.id}">Not the same</button></p>`).join("")}</div></div><div class="outfit-actions" style="margin-top:18px"><button class="btn light" data-close>Close</button><button class="btn primary" data-edit="${i.id}">Edit details</button></div>`;
  },
  edit: (S, i) => {
    const f = (id, label, max = 60) => `<div><label for="e-${id}">${label}</label><input id="e-${id}" maxlength="${max}" value="${esc(i[id])}"></div>`;
    const c = (id, label, all) => `<fieldset style="border:0;padding:0;margin:0"><legend style="font-size:12px;font-weight:800;margin:12px 0 6px">${label}</legend><div class="checks">${all.map((x) => `<label><input type="checkbox" name="e-${id}" value="${x}" ${i[id].includes(x) ? "checked" : ""}>${x}</label>`).join("")}</div></fieldset>`;
    return `<h2 style="margin-top:0">Edit wardrobe item</h2>${i.unsure_fields.length ? `<span class="flag">Please check the ${esc(i.unsure_fields.join(", "))}. ${esc(i.unsure_note)}</span>` : ""}<form id="edit-form" data-id="${i.id}"><label for="e-title">Title</label><input id="e-title" required maxlength="80" value="${esc(i.title)}"><label for="e-colour">Colour</label><input id="e-colour" maxlength="60" value="${esc(i.colour)}"><div class="swatches">${Object.entries(COLOURS).map(([n, x]) => `<button type="button" data-colour="${n}"><i style="background:${x}"></i>${n}</button>`).join("")}</div><div class="two-col"><div><label for="e-category">Category</label><select id="e-category">${CATS.map((x) => `<option ${x === i.category ? "selected" : ""}>${x}</option>`).join("")}</select></div>${f("type", "Type")}${f("pattern", "Pattern")}${f("fabric", "Fabric")}</div><label for="e-description">Description</label><textarea id="e-description" maxlength="800">${esc(i.description)}</textarea><label for="e-tags">Tags, separated by commas</label><input id="e-tags" maxlength="300" value="${esc(i.tags.join(", "))}">${c("season", "Season", SEASONS)}${c("occasion", "Occasion", OCCASIONS)}<button class="btn primary full" style="margin-top:18px">Save item</button><button type="button" class="btn light full" data-close style="margin-top:8px">Cancel</button></form>`;
  },
  who: (S, p) => {
    const found = S.items.filter((i) => i.photo_id === p.id && i.waiting), of = (n) => found.filter((i) => i.person_number === n), loose = found.filter((i) => i.person_number === null);
    const thumbs = (list) => `<div class="who-clothes">${list.map((i) => `<div>${crop(S, i)}<small>${esc(i.title)}</small></div>`).join("")}</div>`;
    return `<h2 style="margin-top:0">Which one is you?</h2><p class="muted">We found ${p.people.length} people and sorted the clothes by who's wearing them. Pick yourself, and only your clothes are kept.</p><div class="who"><img src="${esc(S.urls[p.id])}" alt="${esc(p.name)}">${p.people.map((q) => `<button data-me="${q.number}" data-photo="${p.id}" aria-label="Person ${q.number}: ${esc(q.description)}" style="left:${q.box.x * 100}%;top:${q.box.y * 100}%;width:${q.box.w * 100}%;height:${q.box.h * 100}%"><span>${q.number}</span></button>`).join("")}</div>
${p.people.map((q) => `<section class="who-person"><div class="row"><div><strong>Person ${q.number}</strong><small class="muted">${esc(q.description)}</small></div><button class="btn primary" data-me="${q.number}" data-photo="${p.id}">This is me</button></div>${of(q.number).length ? thumbs(of(q.number)) : `<p class="muted">No clothes found on this person.</p>`}</section>`).join("")}
${loose.length ? `<section class="who-person"><strong>Not being worn, or we couldn't tell</strong><p class="muted">Untick anything that isn't yours.</p><div class="checks">${loose.map((i) => `<label><input type="checkbox" name="loose" value="${i.id}" checked>${esc(i.title)}</label>`).join("")}</div></section>` : ""}
<div class="outfit-actions" style="margin-top:16px"><button class="btn light" data-me="0" data-photo="${p.id}">I'm not in this photo</button><button class="btn light" data-close>Decide later</button></div>`;
  },
  double: (S, i) => {
    const o = S.items.find((x) => x.id === i.possible_duplicate_of);
    return `<h2 style="margin-top:0">Same fit alert!</h2><p>This one might already be in your wardrobe. ${esc(i.duplicate_note)}</p><div class="two-col">${[o, i].map((x) => `<div>${crop(S, x)}<strong>${esc(x.title)}</strong></div>`).join("")}</div><div class="outfit-actions" style="margin-top:16px"><button class="btn primary" data-same="${i.id}">Same item</button><button class="btn light" data-different="${i.id}">It's a different item</button></div>`;
  },
  /** What to change about an outfit. Everything here is optional, but something has to be said. */
  down: (S, o) => {
    const pick = (list) => `<div class="chips">${list.map((x) => `<button type="button" class="chip" aria-pressed="false" data-reason="${esc(x)}">${esc(x)}</button>`).join("")}</div>`;
    return `<h2 style="margin-top:0">What would you change?</h2><p class="muted">Tell us and we'll restyle this outfit with your own clothes. We'll remember it for next time too.</p><div class="change">
<h3>Swap a piece</h3><p class="muted">Tap anything you'd like replaced.</p><div class="swap-row">${pieces(S, o).map((i) => `<button type="button" aria-pressed="false" data-swap-pick="${i.id}">${crop(S, i)}<span>${esc(i.title)}</span></button>`).join("")}</div>
<h3>What isn't working?</h3>${pick(REASONS)}<h3>What would you prefer?</h3>${pick(WISHES)}
<label for="why">Say it in your own words <small>(optional)</small></label><textarea id="why" maxlength="400" placeholder="e.g. Flats instead of heels, and a lighter colour on top"></textarea></div>
<button class="btn primary full" data-revise="${o.id}">✦ Restyle this outfit</button><button class="btn light full" data-send-down="${o.id}">Don't change it, just hide it</button><button class="small-link centre" data-close>Cancel</button>`;
  },
  revising: () => `<div class="limit" role="status"><div class="symbol" aria-hidden="true">✦</div><h2>Restyling your outfit…</h2><p>${busy("Trying your changes with the clothes you own.")}</p><p class="muted">About 15 seconds. You can close this and carry on. We'll tell you when it's ready.</p><button class="btn light full" data-close>Carry on browsing</button></div>`,
  swap: (S, o) => `<h2 style="margin-top:0">Swap an item</h2><p class="muted">Which piece would you like to change?</p><div class="category-grid">${pieces(S, o).map((i) => `<article class="wardrobe-item"><button class="open" data-swap-out="${i.id}" data-outfit="${o.id}">${crop(S, i)}<div class="details"><strong>${esc(i.title)}</strong></div></button></article>`).join("")}</div><button class="btn light full" data-close style="margin-top:14px">Cancel</button>`,
  swapIn: (S, o, out) => {
    const have = new Set(o.item_ids), list = mine(S).filter((x) => x.category === out.category && !have.has(x.id));
    return `<h2 style="margin-top:0">Swap ${esc(out.title)} for…</h2>${list.length ? `<div class="category-grid">${list.map((i) => `<article class="wardrobe-item"><button class="open" data-swap-in="${i.id}" data-old="${out.id}" data-outfit="${o.id}">${crop(S, i)}<div class="details"><strong>${esc(i.title)}</strong></div></button></article>`).join("")}</div>` : `<p>You don't have another item in ${esc(out.category)} yet.</p>`}<button class="btn light full" data-close style="margin-top:14px">Cancel</button>`;
  },
  forgot: (S) => `<h2 style="margin-top:0">Reset your password</h2><p class="muted">We'll email you a link. Open it in this browser.</p><form id="forgot-form"><label for="forgot-email">Email address</label><input id="forgot-email" type="email" required value="${esc(S.email)}" placeholder="you@example.com"><button class="btn primary full" style="margin-top:14px">Send reset link</button><button type="button" class="btn light full" data-close style="margin-top:8px">Cancel</button></form>`,
  remove: () => `<h2 style="margin-top:0">Delete your account?</h2><p>This permanently deletes your profile, photos, catalogue and saved outfits. It can't be undone.</p><form id="delete-form"><label for="confirm">Type DELETE to confirm</label><input id="confirm" required pattern="DELETE" autocomplete="off"><button class="btn danger full" style="margin-top:14px">Delete everything</button><button type="button" class="btn light full" data-close style="margin-top:8px">Keep my account</button></form>`,
};
