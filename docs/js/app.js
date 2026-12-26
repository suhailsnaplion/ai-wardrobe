import { allUrls, cutOut, explain, forecast, hashFile, home, loadAll, lookFiles, moved, ok, photoUrls, ready, run, savePhoto, sb, useTag } from "./api.js?v=20261226b";
import { avoidPicker, callIt, doubles, eta, gendered, hasLook, iso, lookEta, mine, modals, outfitStyles, pieces, plenty, views, waitingPhotos, wearable } from "./views.js?v=20261226b";
import { unwanted } from "./engine.js?v=20261226b";
import { freshStyle, styleActions, styleViews } from "./style.js?v=20261226b";

Object.assign(views, styleViews);
const $ = (q) => document.querySelector(q);
/** Seconds a photo takes to upload and to read, learned from this person's own photos. */
const pace = () => { try { const p = JSON.parse(localStorage.getItem("modo-pace")); if (p?.up > 0 && p?.read > 0) return { look: 50, ...p }; } catch { /* private browsing */ } return { up: 3, read: 14, look: 50 }; };
const learn = (kind, ms) => { S.pace[kind] = Math.max({ up: 1, read: 6, look: 15 }[kind], Math.min(kind === "look" ? 150 : 90, S.pace[kind] * .6 + ms / 1000 * .4)); try { localStorage.setItem("modo-pace", JSON.stringify(S.pace)); } catch { /* private browsing */ } };
const fresh = () => ({ toUpload: 0, jobDone: 0, readAt: 0, lookAt: {}, first: null, revised: null, revising: [], feedback: [], pace: pace(), dropped: null, begun: false, sky: null, screen: "welcome", step: 1, email: "", error: "", items: [], photos: [], outfits: [], wishlist: [], cutouts: {}, products: [], report: null, style: freshStyle(), urls: {}, category: "All", search: "", draft: "", batch: null, note: null, busy: null, dressing: [], uploading: null, weather: null, profile: null, account: null, uid: null });
let shown = "", S = fresh(), lastFocus = null, linksAt = 0, working = false, recovering = false;
const NO_NAV = ["setup", "welcome", "auth", "checkEmail", "newPassword", "onboarding", "closet", "celebration", "firstLook"];

function toast(text) {
  const t = document.createElement("div");
  t.className = "toast";
  t.textContent = text;
  $("#toast-root").append(t);
  setTimeout(() => t.remove(), 4500);
}
function render() {
  const nav = $("#nav"), a = document.activeElement, keep = a?.id && $("#app").contains(a) ? { id: a.id, at: a.selectionStart } : null;
  // Background work redraws the page, so hold on to anything half typed.
  if ($("#plans")) S.draft = $("#plans").value;
  nav.hidden = NO_NAV.includes(S.screen);
  document.body.classList.toggle("no-nav", nav.hidden);
  $("#landing-nav").hidden = S.screen !== "welcome";
  $("#account").hidden = nav.hidden;
  $("#avatar").textContent = (S.profile?.name || S.email || "?").trim()[0]?.toUpperCase() ?? "?";
  document.querySelectorAll("#nav [data-go], #account-menu [data-go]").forEach((b) => {
    const on = b.dataset.go === (["combos", "gaps", "check", "product"].includes(S.screen) ? "style" : S.screen);
    b.classList.toggle("active", on);
    on ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current");
  });
  // Fade in only when moving to another screen, not on every small update.
  const place = S.screen + S.step, still = place === shown ? "still" : "";
  shown = place;
  $("#app").innerHTML = `<section class="screen ${still}">${views[S.screen](S)}</section>`;
  if (keep && $("#" + keep.id)) {
    const n = $("#" + keep.id);
    n.focus({ preventScroll: true });
    if (keep.at != null) try { n.setSelectionRange(keep.at, keep.at); } catch { /* not a text field */ }
  }
}
/** Redraw after background work, unless that would wipe a form being filled in. */
const refresh = () => { if (S.screen !== "profile" && !(S.screen === "onboarding" && S.step < 3)) render(); };
function go(screen) {
  if (S.screen === "home" && $("#plans")) S.draft = $("#plans").value;
  Object.assign(S, { screen, error: "" });
  render();
  scrollTo({ top: 0, behavior: "instant" });
  style.arrived(screen);
  if (["home", "celebration"].includes(screen)) void begin();
}
/** Plans the first three days by itself, once, as soon as the catalogue is ready. */
async function begin() {
  const now = () => ["home", "celebration", "firstLook"].includes(S.screen) && S.profile?.onboarded && !S.begun && !S.busy && !S.toUpload && plenty(S) && !waitingPhotos(S).length &&
    !S.photos.some((p) => ["uploaded", "analysing"].includes(p.status)) &&
    // Plan again if a coming day was planned before today's dressing rules and breaks one of them.
    (!S.outfits.some((o) => o.kind === "plan") || S.outfits.some((o) => o.kind === "plan" && o.for_date > iso() && o.feedback !== "down" && !wearable(S, o) && !S.outfits.some((x) => x.kind === "plan" && x.for_date === o.for_date && x.created_at > o.created_at)));
  if (!now()) return;
  const uid = S.uid;
  await S.sky;                                                     // the plan suits the weather, so wait for the forecast
  if (S.uid !== uid || !now()) return;
  S.begun = true;
  await suggest("plan", "", true);
}
function modal(html, wide) {
  if (!$("#modal-root").innerHTML) lastFocus = document.activeElement;
  $("#modal-root").innerHTML = `<div class="modal-backdrop"><div class="modal ${wide ? "wide" : ""}" role="dialog" aria-modal="true" tabindex="-1">${html}</div></div>`;
  $(".modal").focus();
}
/** Redraws an outfit's popup after it changes, if that popup is open. */
function showing(id) {
  if (!$(`#modal-root [data-showing="${id}"]`)) return style.showing();
  const top = $(".modal").scrollTop;
  modal(modals.outfit(S, find("outfits", id)), true);
  $(".modal").scrollTop = top;
}
function closeModal() {
  $("#modal-root").innerHTML = "";
  if (lastFocus?.isConnected) lastFocus.focus();
}
/** Opens or closes the menu behind the round picture at the top. */
function menu(open, back) {
  if ($("#account-menu").hidden === !open) return;
  $("#account-menu").hidden = !open;
  $("#account-button").setAttribute("aria-expanded", open);
  if (back) $("#account-button").focus();
}
/** Runs an action, showing a readable message if it fails. */
async function attempt(fn) {
  try { return await fn(); } catch (e) { console.error(e); toast(explain(e)); }
}
const find = (list, id) => S[list].find((x) => x.id === id);
async function change(table, id, values) {
  const row = ok(await sb.from(table).update(values).eq("id", id).select().single());
  Object.assign(find(table, id), row);
  return row;
}

// ---------- signing in ----------
async function enter(session) {
  S = { ...fresh(), uid: session.user.id, email: session.user.email };
  const uid = S.uid;
  let all;
  try { all = await loadAll(uid); } catch (e) {
    if (e.code !== "PGRST116") throw e;
    return void await sb.auth.signOut({ scope: "local" });         // no profile: the account was deleted on another device
  }
  if (S.uid !== uid || recovering) return;
  Object.assign(S, all);
  linksAt = Date.now();
  if (!S.profile.onboarded) {
    const known = S.profile.name && gendered(S.profile);
    S.step = known ? 3 : 1;
    S.screen = known && S.items.length ? "closet" : "onboarding";
  } else S.screen = "home";
  render();
  S.sky = loadWeather();
  void begin();
  loadAccount();
  readPhotos();
  for (const o of S.outfits) if (o.look_started && Date.now() - new Date(o.look_started) < 4 * 60_000) void awaitLook(o);
}
/** Someone's picture allowance and plan. The server decides both; this is only for showing them. */
async function loadAccount() {
  const uid = S.uid;
  try {
    const a = await run("account", { task: "status" });
    if (S.uid !== uid) return;
    S.account = a;
    useTag(a.amazon_tag);
    refresh();
  } catch (e) { console.error(e); }                                // the rest of the app works without it
}
async function loadWeather() {
  const uid = S.uid;
  const w = await forecast(S.profile.city);
  if (S.uid !== uid) return;
  S.weather = w?.length === 4 ? w : null;
  if (S.screen === "home") render();
}
async function start() {
  if (moved) return;                                               // on the way to the real address
  if (!ready) { S.screen = "setup"; return render(); }
  // Email links can carry a one-time token instead of a code. Unlike a code, it works in any browser.
  const q = new URLSearchParams(location.search), token = q.get("token_hash"), type = q.get("type"), code = q.has("code");
  if (token && ["signup", "email", "recovery", "magiclink", "invite", "email_change"].includes(type)) {
    history.replaceState(null, "", location.pathname);
    void sb.auth.verifyOtp({ token_hash: token, type }).then(({ error }) => { if (error) toast("That email link has expired or was already used. Please ask for a new one."); });
  }
  const problem = new URLSearchParams(location.search).get("error_description") || new URLSearchParams(location.hash.slice(1)).get("error_description");
  if (problem) {
    toast(/expired|invalid/i.test(problem) ? "That email link has expired. Please ask for a new one." : problem);
    history.replaceState(null, "", location.pathname);
  }
  sb.auth.onAuthStateChange((event, session) => {
    // Supabase asks that no other calls are made inside this callback, so wait a moment.
    setTimeout(() => attempt(async () => {
      if (event === "PASSWORD_RECOVERY") { recovering = true; S.email = session.user.email; return go("newPassword"); }
      if (session && session.user.id !== S.uid && !recovering) return await enter(session);
      if (!session && (S.uid || event === "INITIAL_SESSION")) {
        S = fresh();
        closeModal();
        if (event !== "INITIAL_SESSION" || !code) return render();
        // The link was opened in a different browser from the one it was asked for in.
        history.replaceState(null, "", location.pathname);
        Object.assign(S, { authMode: "login", notice: "If you were confirming your email, that's done: just log in. If you were resetting your password, ask for a new link here and open it in this browser." });
        go("auth");
      }
      if (event === "USER_UPDATED" && recovering) { recovering = false; await enter(session); }
    }), 0);
  });
}

// ---------- photos ----------
async function upload(files) {
  let done = 0, repeats = 0;
  S.toUpload += files.length;
  for (const f of files) {
    const from = Date.now();
    S.uploading = `${++done} of ${files.length}…`;
    render();
    await attempt(async () => {
      const hash = await hashFile(f);
      if (S.photos.some((p) => p.hash === hash)) { repeats++; return; }
      const { photo, url } = await savePhoto(S.uid, f, hash);
      S.photos.push(photo);
      S.urls[photo.id] = url;
      learn("up", Date.now() - from);
      readPhotos();
    });
    S.toUpload--;
  }
  S.uploading = null;
  render();
  if (!working) S.jobDone = 0;
  if (repeats) toast(repeats === 1 ? "Same fit alert! That photo is already in your wardrobe." : `${repeats} photos were already in your wardrobe.`);
}
/** Follows the server while it reads the waiting photos. The server goes from one to the next by itself, so people can leave. */
async function readPhotos() {
  if (working) return;
  working = true;
  const uid = S.uid, open = () => S.photos.filter((p) => ["uploaded", "analysing"].includes(p.status)), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let quiet = 2, misses = 0;                                       // quiet: how many looks in a row found nothing being read
  try {
    while (S.uid === uid && open().length) {
      try {
        if (quiet >= 2) { await run("analyze-photo", { task: "queue" }); quiet = 0; }
        const list = open(), rows = ok(await sb.from("photos").select("*").in("id", list.map((p) => p.id)));
        if (S.uid !== uid) break;
        const ended = rows.filter((r) => ["done", "failed"].includes(r.status)).map((r) => r.id);
        const items = ended.length ? ok(await sb.from("items").select("*").in("photo_id", ended)) : [];
        if (S.uid !== uid) break;
        let moved = false;
        for (const p of list) {
          const row = rows.find((r) => r.id === p.id);
          if (!row) { S.photos = S.photos.filter((x) => x !== p); moved = true; continue; }     // removed on another device
          if (row.status === p.status && row.started_at === p.started_at) { if (row.status === "analysing" && !S.readAt) S.readAt = Math.min(Date.now(), new Date(row.started_at)); continue; }
          moved = true;
          if (row.status === "analysing") S.readAt = Date.now();
          if (ended.includes(p.id)) {
            if (row.status === "done" && S.readAt && p.status === "analysing") learn("read", Date.now() - S.readAt);
            S.items = S.items.filter((i) => i.photo_id !== p.id).concat(items.filter((i) => i.photo_id === p.id));
            S.jobDone++;
            if (!rows.some((r) => r.status === "analysing")) S.readAt = 0;
          }
          Object.assign(p, row);
        }
        quiet = rows.some((r) => r.status === "analysing" && Date.now() - new Date(r.started_at) < 4 * 60_000) ? 0 : quiet + 1;
        misses = 0;
        if (moved) refresh();
      } catch (e) {
        console.error(e);
        if (S.uid !== uid) break;
        if (++misses >= 4) { for (const p of open()) Object.assign(p, { status: "failed", error: explain(e) }); refresh(); break; }
      }
      if (open().length) await wait(document.hidden ? 8000 : 2500);
    }
    if (S.uid === uid && !S.toUpload) {
      S.jobDone = 0;
      // Ask whose clothes are whose while the photo is fresh in mind, unless they're in the middle of something.
      const who = waitingPhotos(S)[0];
      if (who && (["add", "closet"].includes(S.screen) || S.screen === "onboarding" && S.step === 3) && !$("#modal-root").innerHTML) modal(modals.who(S, who), true);
      void begin();
    }
  } finally {
    working = false;
    if (S.uid && S.uid !== uid) void readPhotos();                 // someone else logged in meanwhile
  }
}
/** Clears away the cleaned-up pictures of items that are gone. */
async function tidy(items) {
  const paths = items.map((i) => S.cutouts[i.id]?.path).filter(Boolean);
  items.forEach((i) => { delete S.cutouts[i.id]; });
  if (paths.length) await sb.storage.from("garments").remove(paths);
}
async function removePhoto(p) {
  const n = S.items.filter((i) => i.photo_id === p.id).length;
  if (!confirm(n ? `Remove this photo and its ${n} catalogue ${n === 1 ? "item" : "items"}?` : "Remove this photo?")) return;
  ok(await sb.storage.from("wardrobe").remove([p.path]));
  ok(await sb.from("photos").delete().eq("id", p.id));
  await tidy(S.items.filter((i) => i.photo_id === p.id));
  S.photos = S.photos.filter((x) => x !== p);
  S.items = ok(await sb.from("items").select("*").order("created_at"));
  render();
}
async function retry(list) {
  ok(await sb.from("photos").update({ status: "uploaded", error: null }).in("id", list.map((p) => p.id)));
  for (const p of list) Object.assign(p, { status: "uploaded", error: null });
  render();
  await readPhotos();
}

// ---------- outfits ----------
async function suggest(kind, request, quiet) {
  S.busy = kind;
  render();
  try {
    const days = [1, 2, 3].map((n) => ({ date: iso(n), weather: S.weather?.[n].text ?? "" }));
    const r = await run("suggest", { kind, request, days });
    S.outfits.unshift(...r.outfits);
    S.busy = null;
    if (kind === "plan") {
      S.profile = ok(await sb.from("profiles").select("*").eq("id", S.uid).single());
      if (r.note) toast(r.note);
      if (S.screen === "home") render();
    } else {
      Object.assign(S, { batch: r.outfits[0].batch, note: r.note, draft: "" });
      if ($("#plans")) $("#plans").value = "";
      go("results");
    }
  } catch (e) { quiet ? console.error(e) : toast(explain(e)); } finally {
    if (S.busy) { S.busy = null; refresh(); }
  }
}

/** What someone picked and typed in the "What would you change?" popup. */
const answers = () => ({
  reasons: [...document.querySelectorAll("[data-reason].active")].map((b) => b.dataset.reason),
  replace: [...document.querySelectorAll("[data-swap-pick].active")].map((b) => b.dataset.swapPick), note: $("#why").value.trim(),
});
/** Restyles an outfit from its owner's feedback, then shows the new version wherever they are. */
async function revise(id, said) {
  const uid = S.uid, o = find("outfits", id);
  if (S.revising.includes(id)) return toast("We're already restyling this one.");
  // The outfit may still list an item that was since matched to the one shown.
  const replace = o.item_ids.filter((x) => said.replace.includes(x) || said.replace.includes(find("items", x)?.duplicate_of));
  const { item_ids, title, reason, wear, look_items, revised_at } = o;
  S.revising.push(id);
  modal(modals.revising());
  const waiting = $(".modal");
  try {
    const r = await run("suggest", { kind: "revise", outfit_id: id, ...said, replace });
    if (S.uid !== uid) return;
    Object.assign(o, r.outfit);
    S.feedback.unshift(r.feedback);
    S.revised = { outfit: id, reply: r.reply, before: { item_ids, title, reason, wear, look_items, revised_at } };
    refresh();
    if (waiting.isConnected || !$("#modal-root").innerHTML) modal(modals.outfit(S, o), true);
    else toast(`"${o.title}" has been restyled.`);
  } catch (e) {
    if (S.uid !== uid) return;
    console.error(e);
    if (waiting.isConnected) closeModal();
    toast(explain(e));
  } finally { S.revising = S.revising.filter((x) => x !== id); }
}
/** Waits for a picture that was already being made when the page was opened. */
async function awaitLook(o) {
  const uid = S.uid, from = new Date(o.look_started).getTime();
  if (S.dressing.includes(o.id)) return;
  S.dressing.push(o.id);
  S.lookAt[o.id] = Math.min(from, Date.now());
  refresh();
  while (Date.now() - from < 4 * 60_000) {
    await new Promise((r) => setTimeout(r, 4000));
    if (S.uid !== uid) return;
    const row = await attempt(async () => ok(await sb.from("outfits").select("*").eq("id", o.id).maybeSingle()));
    if (row === undefined) continue;                                // offline, so ask again shortly
    if (row?.look_started) continue;
    if (row) {
      const links = await photoUrls(lookFiles(uid, [row])).catch(() => ({}));
      if (S.uid !== uid) return;
      Object.assign(o, row);
      Object.assign(S.urls, links);
      toast(hasLook(S, o) ? `"${o.title}" is ready to see on a model.` : `The picture of "${o.title}" didn't work. Please try again.`);
    }
    break;
  }
  S.dressing = S.dressing.filter((x) => x !== o.id);
  refresh();
  void loadAccount();
}
/** Makes the picture of an outfit on a dummy model. People can keep using the app meanwhile. */
async function dress(id, again, note = "") {
  const uid = S.uid, o = find("outfits", id);
  if (S.dressing.includes(id)) return;
  S.dressing.push(id);
  S.lookAt[id] = Date.now();
  refresh();
  let running = false;
  try {
    const images = await Promise.all(pieces(S, o).map(async (i) => ({ item_id: i.id, jpeg: await cutOut(S.urls[i.photo_id], i.box) })));
    const { look_items } = await run("try-on", { outfit_id: id, images, again, note });
    if (S.uid !== uid) return;
    learn("look", Date.now() - S.lookAt[id]);
    if (note) S.feedback = ok(await sb.from("outfit_feedback").select("*").order("created_at", { ascending: false }).limit(200));
    const links = await photoUrls(lookFiles(uid, [{ id, look_items }]));
    if (S.uid !== uid) return;
    o.look_items = look_items;
    Object.assign(S.urls, links);
    if (!hasLook(S, o)) return;                                    // an item was swapped meanwhile
    if (["home", "results", "saved", "combos", "firstLook"].includes(S.screen) && !$("#modal-root").innerHTML) modal(modals.look(S, o));
    else toast(`"${o.title}" is ready to see on a model.`);
  } catch (e) {
    if (S.uid === uid) {
      console.error(e);
      if (e.code === "look_limit") { if (S.account) S.account.quota = e.quota; modal(modals.limit(S, e.quota)); } else if (e.code === "look_running") running = true;
      else toast(explain(e));
    }
  } finally {
    if (S.uid === uid) { S.dressing = S.dressing.filter((x) => x !== id); refresh(); void loadAccount(); if (running) void awaitLook({ ...o, look_started: new Date().toISOString() }); }
  }
}

function readProfile() {
  const age = $("#age").value ? Number($("#age").value) : null;
  const v = { name: $("#name").value.trim(), age, gender: document.querySelector("[name=gender]:checked")?.value ?? "", height_cm: Number($("#height").value) || null, build: $("#build").value, city: $("#city").value.trim() };
  if (!v.name) { $("#name").focus(); throw new Error("Please add your name."); }
  if (!v.gender) { $("[name=gender]").focus(); throw new Error("Please choose Women or Men to continue."); }
  if (age !== null && !(Number.isInteger(age) && age >= 13 && age <= 100)) throw new Error("Age must be between 13 and 100.");
  return v;
}
async function saveProfile(values) {
  const city = S.profile.city;
  S.profile = ok(await sb.from("profiles").update(values).eq("id", S.uid).select().single());
  if (S.profile.city !== city) S.sky = loadWeather();
  if (values.avoid) await tidyPlans();
}
/** Takes accessories someone no longer wants out of the days still ahead. Saved outfits and ones already pictured stay as they are. */
async function tidyPlans() {
  for (const o of S.outfits.filter((x) => x.for_date >= iso() && !x.saved && !hasLook(S, x))) {
    const styles = outfitStyles(S, o), ids = o.item_ids.filter((id) => { const i = find("items", id); return !i || !unwanted(i, styles, S.profile.avoid); });
    if (ids.length < o.item_ids.length) await change("outfits", o.id, { item_ids: ids });
  }
}
/** Redraws only the accessory choices, so nothing else typed on the page is lost. */
function redrawAvoid(focus) {
  $("#avoid").outerHTML = avoidPicker(S.profile);
  $(focus)?.focus({ preventScroll: true });
}

const actions = {
  welcome: () => go("welcome"),
  signup: () => { S.authMode = "signup"; go("auth"); },
  login: () => { S.authMode = "login"; go("auth"); },
  forgot: () => modal(modals.forgot(S)),
  back: () => { S.step--; go("onboarding"); },
  next: async () => {
    if (S.step === 1 && $("#name")) await saveProfile(readProfile());
    if (S.step === 2) await saveProfile({ colours: S.profile.colours, styles: S.profile.styles, avoid: S.profile.avoid });
    if (S.step === 3) return go("closet");
    S.step++;
    go("onboarding");
  },
  "more-photos": () => { S.step = 3; go("onboarding"); },
  celebrate: async () => { await saveProfile({ onboarded: true }); go("celebration"); },
  "first-look": async () => {
    if (!S.outfits.some((o) => o.id === S.first)) {
      const planned = S.outfits.find((o) => o.kind === "plan" && o.for_date >= iso() && o.feedback !== "down" && wearable(S, o) && pieces(S, o).length);
      const o = planned ?? await style.first() ?? S.outfits.find((x) => x.feedback !== "down" && pieces(S, x).length);
      if (!o) { toast("We need a few more clothes for that. Add another photo or two."); return go("add"); }
      S.first = o.id;
    }
    go("firstLook");
    if (!S.profile.first_look_seen) await saveProfile({ first_look_seen: true });
  },
  "plan-days": () => suggest("plan", ""),
  "style-plans": () => {
    const v = $("#plans").value.trim();
    return v ? suggest("occasion", v) : toast("Please describe your plans first.");
  },
  wishlist: async () => {
    const m = S.profile.missing_piece;
    if (!S.wishlist.some((w) => w.name === m.name)) S.wishlist.push(ok(await sb.from("wishlist").insert({ name: m.name, reason: m.reason }).select().single()));
    toast(`${m.name} is on your wishlist.`);
  },
  "retry-all": () => retry(S.photos.filter((p) => p.status === "failed")),
  "save-profile": async () => {
    await saveProfile({ ...readProfile(), colours: S.profile.colours, styles: S.profile.styles, avoid: S.profile.avoid });
    toast("Profile updated.");
  },
  upgrade: async () => {
    if (!S.account) await loadAccount();
    if (!S.account) throw new Error("We couldn't load the plans. Please try again.");
    modal(S.account.asked ? modals.upgraded() : modals.upgrade(S));
  },
  logout: async () => { ok({ error: (await sb.auth.signOut({ scope: "local" })).error }); },
  "delete-account": () => modal(modals.remove()),
};

// Buttons carry one data attribute that names what they do.
const clicks = {
  action: (v) => actions[v]?.(),
  go: (v) => go(v),
  open: (v) => { S.batch = v; S.note = null; go("results"); },
  category: (v) => { S.category = v; render(); },
  toggle: (k, b) => {
    const v = b.dataset.value, l = S.profile[k];
    S.profile[k] = l.includes(v) ? l.filter((x) => x !== v) : [...l, v];
    b.classList.toggle("active");
    b.setAttribute("aria-pressed", S.profile[k].includes(v));
  },
  avoid: (v) => {
    const l = S.profile.avoid;
    S.profile.avoid = l.some((a) => a.what === v) ? l.filter((a) => a.what !== v) : [...l, { what: v, styles: [] }];
    redrawAvoid(`[data-avoid="${CSS.escape(v)}"]`);
  },
  avoidAdd: () => {
    const v = $("#avoid-own").value.trim().replace(/\s+/g, " ");
    if (v.length < 3) return toast("Type the name of the accessory first.");
    if (S.profile.avoid.length >= 20) return toast("That's the most we can remember. Remove one first.");
    if (!S.profile.avoid.some((a) => a.what.toLowerCase() === v.toLowerCase())) S.profile.avoid = [...S.profile.avoid, { what: v, styles: [] }];
    redrawAvoid("#avoid-own");
  },
  avoidStyle: (v, b) => {
    const { what } = b.dataset;
    S.profile.avoid = S.profile.avoid.map((a) => a.what !== what ? a : { what, styles: !v ? [] : a.styles.includes(v) ? a.styles.filter((x) => x !== v) : [...a.styles, v] });
    redrawAvoid(`[data-avoid-style="${v}"][data-what="${CSS.escape(what)}"]`);
  },
  drop: async (v, b) => {
    const o = find("outfits", b.dataset.outfit), pictured = hasLook(S, o), before = o.item_ids;
    // The outfit may still list an item that was since matched to this one.
    await change("outfits", o.id, { item_ids: before.filter((id) => id !== v && find("items", id)?.duplicate_of !== v) });
    S.dropped = { outfit: o.id, item: v, before };
    render();
    showing(o.id);
    if (pictured) toast("Removed. Make a new model picture to see it without.");
  },
  putBack: async () => {
    const { outfit, before } = S.dropped;
    await change("outfits", outfit, { item_ids: before });
    S.dropped = null;
    render();
    showing(outfit);
  },
  skip: async (inStyle) => {
    const what = callIt(find("items", S.dropped.item)), old = S.profile.avoid.find((a) => a.what === what);
    await saveProfile({ avoid: [...S.profile.avoid.filter((a) => a.what !== what), { what, styles: inStyle ? [...new Set([...(old?.styles ?? []), inStyle])] : [] }] });
    render();
    showing(S.dropped.outfit);
  },
  plan: (v) => { $("#plans").value = `I have a ${v.toLowerCase()} ${v === "Office" ? "day" : v === "Travel" ? "day" : v === "Date" ? "night" : "to go to"} coming up. Suggest an outfit.`; $("#plans").focus(); },
  show: (v) => modal(modals.outfit(S, find("outfits", v)), true),
  item: (v) => modal(modals.item(S, find("items", v)), true),
  edit: (v) => modal(modals.edit(S, find("items", v))),
  colour: (v) => { $("#e-colour").value = v; },
  delete: async (v) => {
    if (!confirm("Remove this item from your catalogue?")) return;
    ok(await sb.from("items").delete().eq("id", v));
    await tidy(S.items.filter((i) => i.id === v || i.duplicate_of === v));
    S.items = S.items.filter((i) => i.id !== v && i.duplicate_of !== v);
    render();
  },
  retry: (v) => retry([find("photos", v)]),
  removePhoto: (v) => removePhoto(find("photos", v)),
  who: (v) => modal(modals.who(S, find("photos", v)), true),
  me: async (v, b) => {
    const p = find("photos", b.dataset.photo), n = Number(v);
    const theirs = S.items.filter((i) => i.photo_id === p.id && i.waiting && i.person_number !== null && i.person_number !== n).map((i) => i.id);
    theirs.push(...[...document.querySelectorAll("[name=loose]:not(:checked)")].map((x) => x.value));
    if (theirs.length) ok(await sb.from("items").delete().in("id", theirs));
    ok(await sb.from("items").update({ waiting: false }).eq("photo_id", p.id));
    S.items = S.items.filter((i) => !theirs.includes(i.id));
    S.items.forEach((i) => { if (i.photo_id === p.id) i.waiting = false; });
    await change("photos", p.id, { me: n });
    render();
    const next = waitingPhotos(S)[0];
    next ? modal(modals.who(S, next), true) : closeModal();
    void begin();
  },
  double: (v) => modal(modals.double(S, find("items", v))),
  same: async (v) => {
    const i = find("items", v);
    // Anything already matched to this item moves to the one we keep.
    ok(await sb.from("items").update({ duplicate_of: i.possible_duplicate_of }).eq("duplicate_of", i.id));
    S.items.forEach((x) => { if (x.duplicate_of === i.id) x.duplicate_of = i.possible_duplicate_of; });
    await change("items", v, { duplicate_of: i.possible_duplicate_of, possible_duplicate_of: null });
    nextDouble("Matched. We'll count it once.");
  },
  different: async (v) => { await change("items", v, { possible_duplicate_of: null }); nextDouble("Kept as two items."); },
  unmatch: async (v) => { await change("items", v, { duplicate_of: null }); closeModal(); render(); toast("Separated into two items."); },
  up: async (v) => { const o = find("outfits", v), on = o.feedback !== "up"; await change("outfits", v, { feedback: on ? "up" : null, feedback_note: null }); render(); showing(v); if (on) toast("Great choice. Noted."); },
  down: (v) => modal(modals.down(S, find("outfits", v)), true),
  swapPick: (_, b) => b.setAttribute("aria-pressed", b.classList.toggle("active")),
  reason: (_, b) => { const on = b.classList.toggle("active"); b.setAttribute("aria-pressed", on); },
  sendDown: async (v) => {
    const said = answers(), o = find("outfits", v);
    await change("outfits", v, { feedback: "down", feedback_note: [...said.reasons, said.note].filter(Boolean).join("; ").slice(0, 300) });
    S.feedback.unshift(ok(await sb.from("outfit_feedback").insert({ outfit_id: v, kind: "skip", item_ids: o.item_ids, replaced: said.replace, reasons: said.reasons, note: said.note }).select().single()));
    closeModal();
    S.screen === "firstLook" ? go("home") : render();
    toast("Hidden. We'll use what you told us for the next ones.");
  },
  revise: async (v) => {
    const said = answers();
    if (!said.reasons.length && !said.note && !said.replace.length) return toast("Tap a piece or a choice, or type what you'd like changed.");
    void revise(v, said);
  },
  unrevise: async (v) => {
    const { before } = S.revised;
    await change("outfits", v, before);
    S.revised = null;
    render();
    showing(v);
  },
  forget: async (v) => {
    ok(await sb.from("outfit_feedback").delete().in("id", v.split(",")));
    S.feedback = S.feedback.filter((f) => !v.split(",").includes(f.id));
    // Only this row goes, so nothing half typed in the profile above it is lost.
    const row = $(`[data-forget="${v}"]`)?.closest("li");
    row?.remove();
    toast("Forgotten.");
  },
  save: async (v) => { const o = await change("outfits", v, { saved: !find("outfits", v).saved }); render(); showing(v); toast(o.saved ? "Outfit saved." : "Removed from saved."); },
  wear: async (v) => {
    const o = find("outfits", v), on = o.for_date ?? iso();
    ok(await sb.from("wears").upsert({ outfit_id: v, item_ids: pieces(S, o).map((i) => i.id), worn_on: on }, { onConflict: "user_id,outfit_id,worn_on" }));
    toast("Looking good. We'll suggest something different next time.");
  },
  look: (v) => { const o = find("outfits", v); if (hasLook(S, o)) return modal(modals.look(S, o));
    if ($("#modal-root").innerHTML) closeModal();
    void dress(v);
    toast("Making your picture. It will appear on the outfit's card.");
  },
  relook: (v) => { const note = $("#look-note")?.value.trim() ?? ""; closeModal(); void dress(v, true, note); },
  swap: (v) => modal(modals.swap(S, find("outfits", v))),
  swapOut: (v, b) => modal(modals.swapIn(S, find("outfits", b.dataset.outfit), find("items", v))),
  swapIn: async (v, b) => {
    const o = find("outfits", b.dataset.outfit), old = b.dataset.old;
    // The outfit may still list an item that was since matched to this one.
    const isOld = (id) => id === old || find("items", id)?.duplicate_of === old;
    await change("outfits", o.id, { item_ids: o.item_ids.map((id) => isOld(id) ? v : id).filter((id, n, all) => all.indexOf(id) === n) });
    closeModal();
    render();
    toast("Item swapped.");
  },
  removeWish: async (v) => { ok(await sb.from("wishlist").delete().eq("id", v)); S.wishlist = S.wishlist.filter((w) => w.id !== v); render(); },
  close: () => closeModal(),
  menu: () => menu($("#account-menu").hidden),
};
function nextDouble(text) {
  render();
  toast(text);
  const next = doubles(S)[0];
  next ? modal(modals.double(S, next)) : closeModal();
}

const forms = {
  "auth-form": async () => {
    const password = $("#auth-password").value;
    S.email = $("#auth-email").value.trim();
    const email = S.email;
    if (S.authMode === "login") return ok(await sb.auth.signInWithPassword({ email, password }));
    const { user, session } = ok(await sb.auth.signUp({ email, password, options: { emailRedirectTo: home } }));
    if (user && !session) go("checkEmail");
  },
  "forgot-form": async () => {
    ok(await sb.auth.resetPasswordForEmail($("#forgot-email").value.trim(), { redirectTo: home }));
    closeModal();
    toast("If that email has an account, a reset link is on its way.");
  },
  "password-form": async () => { ok(await sb.auth.updateUser({ password: $("#new-password").value })); toast("Password saved."); },
  "upgrade-form": async () => {
    const { asked } = await run("account", { task: "upgrade", plan: document.querySelector("[name=plan]:checked")?.value });
    S.account.asked = asked;
    modal(modals.upgraded());
    if (S.screen === "profile") $(".allowance button")?.replaceWith(Object.assign(document.createElement("p"), { className: "asked", textContent: "✓ Upgrade requested" }));
  },
  "delete-form": async () => {
    await run("delete-account", { confirm: "DELETE" });
    closeModal();
    await sb.auth.signOut({ scope: "local" });
    toast("Your account and photos have been deleted.");
  },
  "edit-form": async (f) => {
    const v = (id) => $("#e-" + id).value.trim(), many = (id) => [...document.querySelectorAll(`[name=e-${id}]:checked`)].map((x) => x.value);
    const tags = [...new Set(v("tags").split(",").map((t) => t.trim().toLowerCase().slice(0, 30)).filter(Boolean))].slice(0, 12);
    if (!v("title")) throw new Error("Please add a title.");
    // Saving means the user has looked it over, so the "please check" note goes.
    await change("items", f.dataset.id, { title: v("title"), colour: v("colour"), category: v("category"), type: v("type"), pattern: v("pattern"), fabric: v("fabric"), description: v("description"), tags, season: many("season"), occasion: many("occasion"), unsure_fields: [], unsure_note: null });
    closeModal();
    render();
    toast("Item updated.");
  },
};

const style = styleActions({ state: () => S, refresh, render, go, toast, modal, closeModal, change, upload, clicks, explain });
Object.assign(forms, style.forms);

document.addEventListener("click", async (e) => {
  if (!e.target.closest("#account-button")) menu(false);
  if (e.target.closest(".app-header .brand") && S.screen !== "welcome") {
    e.preventDefault();
    if (S.profile?.onboarded) go("home");
    else if (!S.uid && S.screen !== "setup") go("welcome");
    return;
  }
  if (e.target.classList?.contains("modal-backdrop")) return closeModal();
  const b = e.target.closest("button");
  if (!b || b.disabled) return;
  const key = Object.keys(b.dataset).find((k) => clicks[k]);
  if (!key) return;
  await attempt(async () => {
    // Swallow double taps while a save is under way.
    if (b.dataset.busy) return;
    b.dataset.busy = "1";
    try { await clicks[key](b.dataset[key], b); } finally { delete b.dataset.busy; }
  });
});
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target, b = f.querySelector("button:not([type=button])");
  if (b.disabled || !forms[f.id]) return;
  b.disabled = true;
  try { S.error = ""; await forms[f.id](f); } catch (x) {
    console.error(x);
    if (["auth-form", "password-form"].includes(f.id)) { S.error = explain(x); render(); } else toast(explain(x));
  } finally { b.disabled = false; }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "files" && e.target.files.length) upload([...e.target.files]);
  attempt(() => style.changed(e));
});
// Photos can be dropped on the upload panel. A near miss does nothing, instead of the browser opening the photo.
for (const type of ["dragover", "dragleave", "drop"]) document.addEventListener(type, (e) => {
  const panel = $(".uploader");
  if (!panel || !e.dataTransfer?.types.includes("Files")) return;
  e.preventDefault();
  const over = panel.contains(e.target);
  panel.classList.toggle("over", type === "dragover" && over);
  if (type !== "drop" || !over || S.uploading) return;
  const files = [...e.dataTransfer.files].filter((f) => /^image\/(jpeg|png|webp)$/.test(f.type));
  if (files.length) upload(files); else toast("Please drop JPG, PNG or WebP photos.");
});
document.addEventListener("input", (e) => {
  if (e.target.id === "wardrobe-search") { S.search = e.target.value; render(); }
  style.typed(e);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("#account-menu").hidden) return menu(false, true);
  if (!$("#modal-root").innerHTML) return;
  if (e.key === "Escape") return closeModal();
  if (e.key !== "Tab") return;
  const f = [...$(".modal").querySelectorAll("button,input,select,textarea,a[href]")].filter((x) => !x.disabled);
  if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === $(".modal"))) { e.preventDefault(); f.at(-1).focus(); }
  else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
});
// Private photo links expire after an hour, so renew them when someone comes back.
document.addEventListener("visibilitychange", () => {
  if (document.hidden || !S.uid || Date.now() - linksAt < 45 * 60_000) return;
  attempt(async () => { S.urls = await allUrls(S.uid, S); linksAt = Date.now(); refresh(); });
});
// Keeps "time left" counting down without redrawing the page.
setInterval(() => { for (const el of document.querySelectorAll("[data-eta]")) { const t = el.dataset.eta === "photos" ? eta(S) : lookEta(S, el.dataset.eta); if (el.textContent !== t) el.textContent = t; } }, 1000);
start();
