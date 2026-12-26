// Everything that talks to Supabase or the weather service.
import { SITE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config.js?v=20261226c";
import { tagLink } from "./links.js?v=20261226c";

export const ready = Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);
const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
/** Where links in emails should bring people back to: the real site, or this computer while developing. */
export const home = local || !SITE_URL ? location.origin + location.pathname : SITE_URL;
/** The old GitHub address hands everyone on to the real one, along with any sign-in code an email link carried.
    This has to happen before the sign-in library starts, because each code only works once. */
export const moved = /\.github\.io$/.test(location.hostname) && Boolean(SITE_URL);
if (moved) location.replace(SITE_URL + location.search + location.hash);
export const sb = ready && !moved
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { flowType: "pkce" } })
  : null;

export function ok({ data, error }) {
  if (error) throw error;
  return data;
}

/** Turns any error into one plain sentence. */
export function explain(e) {
  const m = e?.message || String(e);
  if (/invalid login credentials/i.test(m)) return "That email and password don't match.";
  if (/email not confirmed/i.test(m)) return "Please open the confirmation link in your email first.";
  if (/already registered/i.test(m)) return "There's already an account with this email. Try logging in.";
  if (/rate limit/i.test(m)) return "Too many tries. Please wait a while and try again.";
  if (/failed to fetch|networkerror|load failed/i.test(m)) return "We couldn't connect. Check your internet and try again.";
  return m;
}

/** Calls one of our server functions and surfaces its own message when it fails. */
export async function run(name, body) {
  const { data, error } = await sb.functions.invoke(name, { body });
  if (!error) return data;
  const info = await error.context?.json?.().catch(() => null);
  throw Object.assign(new Error(info?.error || explain(error)), { code: info?.code, quota: info?.quota });
}

let amazonTag = "";
/** Remembers the affiliate tag the server is set up with. */
export const useTag = (tag) => { amazonTag = tag || ""; };
/** Every link to a shop goes through here on its way to the page, so older saved ones carry the tag too. */
export const shopLink = (url) => tagLink(url, amazonTag);

export async function loadAll(uid) {
  const [profile, photos, items, outfits, combos, wishlist, cutouts, products, report, feedback] = await Promise.all([
    sb.from("profiles").select("*").eq("id", uid).single().then(ok),
    sb.from("photos").select("*").order("created_at").then(ok),
    sb.from("items").select("*").order("created_at").then(ok),
    sb.from("outfits").select("*").neq("kind", "combo").order("created_at", { ascending: false }).limit(200).then(ok),
    sb.from("outfits").select("*").eq("kind", "combo").order("created_at", { ascending: false }).limit(800).then(ok),
    sb.from("wishlist").select("*").then(ok),
    sb.from("cutouts").select("*").then(ok),
    sb.from("products").select("*").order("created_at", { ascending: false }).limit(200).then(ok),
    sb.from("gap_reports").select("*").maybeSingle().then(ok),
    sb.from("outfit_feedback").select("*").order("created_at", { ascending: false }).limit(200).then(ok),
  ]);
  const S = { profile, photos, items, outfits: [...outfits, ...combos], wishlist, cutouts: Object.fromEntries(cutouts.map((c) => [c.item_id, c])), products, report, feedback };
  return { ...S, urls: await allUrls(uid, S) };
}
/** Temporary links for every picture someone has. */
export async function allUrls(uid, S) {
  const [a, b] = await Promise.all([photoUrls([...S.photos, ...lookFiles(uid, S.outfits)]), photoUrls([
    ...Object.values(S.cutouts).map((c) => ({ id: `cut-${c.item_id}`, path: c.path })),
    ...S.products.flatMap((p) => [{ id: `product-${p.id}`, path: `${uid}/product-${p.id}` }, ...p.cut_width ? [{ id: `cut-${p.id}`, path: `${uid}/cut-${p.id}` }] : []]),
  ], "garments")]);
  return { ...a, ...b };
}

/** The saved pictures of outfits on a model, in the shape photoUrls expects. */
export const lookFiles = (uid, outfits) => outfits.filter((o) => o.look_items).map((o) => ({ id: o.id, path: `${uid}/look-${o.id}.jpg` }));

/** Private photos need temporary links. These last an hour. */
export async function photoUrls(photos, bucket = "wardrobe") {
  const urls = {};
  for (let i = 0; i < photos.length; i += 100) {
    const part = photos.slice(i, i + 100);
    const links = ok(await sb.storage.from(bucket).createSignedUrls(part.map((p) => p.path), 3600));
    links.forEach((l, n) => { if (l.signedUrl) urls[part[n].id] = l.signedUrl; });
  }
  return urls;
}

export async function hashFile(file) {
  const d = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Saves one of our own cleaned-up or product pictures, apart from the original photos. */
export async function saveGarment(path, blob) {
  ok(await sb.storage.from("garments").upload(path, blob, { contentType: blob.type, upsert: true }));
}

/** Shrinks a photo to 1600px and re-saves it, which also removes its location data. */
export async function shrink(file) {
  let bmp;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(/hei[cf]/i.test(file.type + file.name)
      ? `This browser can't open ${file.name}. Use Safari, or save the photo as JPG first.`
      : `We couldn't open ${file.name}. Is it a photo?`);
  }
  const s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * s));
  c.height = Math.max(1, Math.round(bmp.height * s));
  const g = c.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.88));
  if (!blob) throw new Error(`We couldn't prepare ${file.name}.`);
  return { blob, width: c.width, height: c.height };
}

/** Opens a picture so its pixels can be read. */
export async function picture(url) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = url;
  try { await img.decode(); } catch { throw new Error("We couldn't open one of your photos. Please refresh and try again."); }
  return img;
}

/** Cuts one item out of its photo, as the text of a small JPEG. */
export async function cutOut(url, box) {
  const img = await picture(url);
  const pad = 0.02, x = Math.max(0, box.x - pad), y = Math.max(0, box.y - pad);
  const w = (Math.min(1, box.x + box.w + pad) - x) * img.naturalWidth, h = (Math.min(1, box.y + box.h + pad) - y) * img.naturalHeight;
  const s = Math.min(1, 1024 / Math.max(w, h)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * s));
  c.height = Math.max(1, Math.round(h * s));
  c.getContext("2d").drawImage(img, x * img.naturalWidth, y * img.naturalHeight, w, h, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.9).split(",")[1];
}

export async function savePhoto(uid, file, hash) {
  const { blob, width, height } = await shrink(file);
  const id = crypto.randomUUID(), path = `${uid}/${id}.jpg`;
  ok(await sb.storage.from("wardrobe").upload(path, blob, { contentType: "image/jpeg" }));
  const { data, error } = await sb.from("photos")
    .insert({ id, path, hash, name: file.name.slice(0, 200), width, height }).select().single();
  if (error) {
    await sb.storage.from("wardrobe").remove([path]);
    throw error;
  }
  return { photo: data, url: URL.createObjectURL(blob) };
}

const SKY = [[0, "☀️", "Clear"], [2, "🌤️", "Partly sunny"], [3, "☁️", "Cloudy"], [48, "🌫️", "Foggy"], [57, "🌦️", "Drizzle"],
  [67, "🌧️", "Rain"], [77, "❄️", "Snow"], [82, "🌧️", "Showers"], [86, "❄️", "Snow showers"], [99, "⛈️", "Thunderstorms"]];

/** Today and the next three days, or null if the city or service can't be reached. */
export async function forecast(city) {
  if (!city) return null;
  try {
    const place = (await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(city)}`)).json()).results?.[0];
    if (!place) return null;
    const { daily: d } = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}` +
      "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=4")).json();
    return d.time.map((date, i) => {
      const [, icon, label] = SKY.find(([max]) => d.weather_code[i] <= max) ?? SKY[2];
      const hi = Math.round(d.temperature_2m_max[i]), lo = Math.round(d.temperature_2m_min[i]);
      return { date, icon, label, hi, lo, text: `${label}, ${lo} to ${hi}°C, ${d.precipitation_probability_max[i] ?? 0}% chance of rain` };
    });
  } catch {
    return null;
  }
}
