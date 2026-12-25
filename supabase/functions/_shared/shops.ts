// Everything about shops: which ones we know, search links, affiliate links, and real product search.
import { cut } from "./common.ts";
import { tagLink } from "./links.js";

const SHOPS: Record<string, { name: string; pictures: string[] }> = {
  "myntra.com": { name: "Myntra", pictures: ["myntassets.com"] },
  "amazon.in": { name: "Amazon", pictures: ["media-amazon.com", "ssl-images-amazon.com"] },
  "amazon.com": { name: "Amazon", pictures: ["media-amazon.com", "ssl-images-amazon.com"] },
  "amzn.in": { name: "Amazon", pictures: ["media-amazon.com"] },
  "amzn.to": { name: "Amazon", pictures: ["media-amazon.com"] },
  "amzn.eu": { name: "Amazon", pictures: ["media-amazon.com"] },
  "a.co": { name: "Amazon", pictures: ["media-amazon.com"] },
  "ajio.com": { name: "AJIO", pictures: ["ajio.com"] },
  "flipkart.com": { name: "Flipkart", pictures: ["flixcart.com"] },
  "nykaafashion.com": { name: "Nykaa Fashion", pictures: ["nykaa.com", "nykaafashion.com"] },
  "tatacliq.com": { name: "Tata CLiQ", pictures: ["tatacliq.com"] },
  "hm.com": { name: "H&M", pictures: ["hm.com"] },
  "zara.com": { name: "Zara", pictures: ["zara.net"] },
  "uniqlo.com": { name: "Uniqlo", pictures: ["uniqlo.com"] },
  "bewakoof.com": { name: "Bewakoof", pictures: ["bewakoof.com"] },
  "snitch.com": { name: "Snitch", pictures: ["shopify.com", "snitch.com"] },
  "snitch.co.in": { name: "Snitch", pictures: ["shopify.com", "snitch.co.in"] },
  "thesouledstore.com": { name: "The Souled Store", pictures: ["thesouledstore.com"] },
  "fabindia.com": { name: "Fabindia", pictures: ["fabindia.com"] },
  "manyavar.com": { name: "Manyavar", pictures: ["manyavar.com"] },
};
const within = (host: string, domain: string) => host === domain || host.endsWith("." + domain);

/** The shop a web address belongs to, or null. Only these shops are ever contacted. */
export function shopOf(address: string) {
  let u: URL;
  try { u = new URL(address); } catch { return null; }
  if (u.protocol !== "https:" || u.port || u.username) return null;
  const domain = Object.keys(SHOPS).find((d) => within(u.hostname, d));
  return domain ? { ...SHOPS[domain], url: u } : null;
}
export const pictureFrom = (address: string, shop: { pictures: string[] }) => {
  try { const u = new URL(address); return u.protocol === "https:" && !u.port && shop.pictures.some((d) => within(u.hostname, d)) ? u.href : null; } catch { return null; }
};

/** The owner's Amazon Associates tag, or "" while none is set. */
export const amazonTag = () => { const t = (Deno.env.get("AMAZON_AFFILIATE_TAG") ?? "").trim(); return /^[A-Za-z0-9_-]{1,64}$/.test(t) ? t : ""; };

/** Adds the site owner's affiliate details, when they have set some. */
export function affiliate(address: string): string {
  const shop = shopOf(address), myntra = Deno.env.get("MYNTRA_AFFILIATE_PREFIX");
  if (shop?.name === "Myntra" && myntra?.startsWith("https://")) return myntra + encodeURIComponent(address);
  return tagLink(address, amazonTag());
}

export type Found = { title: string; brand: string; price: number | null; url: string; image: string; store: string; asin?: string };
export const canSearch = () => Boolean(Deno.env.get("SERPAPI_KEY"));

/** Search pages that always work, even when product search isn't switched on. */
export function searchLinks(query: string, budget?: number | null) {
  const words = cut(query, 80), slug = words.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return [
    { store: "Myntra", url: affiliate(`https://www.myntra.com/${slug}?rawQuery=${encodeURIComponent(words)}`) },
    { store: "Amazon", url: affiliate(`https://www.amazon.in/s?k=${encodeURIComponent(words)}${budget ? `&rh=p_36%3A-${budget}00` : ""}`) },
  ];
}

// deno-lint-ignore no-explicit-any
async function ask(params: Record<string, string>): Promise<any> {
  try {
    const res = await fetch("https://serpapi.com/search?" + new URLSearchParams({ ...params, output: "json", api_key: Deno.env.get("SERPAPI_KEY")! }), { signal: AbortSignal.timeout(20_000) });
    const data = await res.json();
    if (!res.ok || data.error) console.error("Product search", res.status, data.error);
    return res.ok ? data : {};
  } catch (e) {
    console.error("Product search unreachable", (e as Error).name);       // never log the address: it carries the key
    return {};
  }
}
const rupees = (v: unknown, text?: unknown) => {
  const n = typeof v === "number" ? v : Number(String(text ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};
const web = (v: unknown) => typeof v === "string" && v.startsWith("https://") && v.length < 2000 ? v : "";

export async function onAmazon(query: string): Promise<Found[]> {
  const d = await ask({ engine: "amazon", amazon_domain: "amazon.in", k: query });
  // deno-lint-ignore no-explicit-any
  return (d.organic_results ?? []).flatMap((r: any) => {
    const asin = /^[A-Z0-9]{10}$/.test(r.asin ?? "") ? r.asin : "", image = web(r.thumbnail);
    return asin && image && r.title ? [{ title: cut(r.title, 160), brand: cut(r.brand, 60), price: rupees(r.extracted_price, r.price), url: affiliate(`https://www.amazon.in/dp/${asin}`), image, store: "Amazon", asin }] : [];
  });
}
export async function onMyntra(query: string): Promise<Found[]> {
  const d = await ask({ engine: "google_shopping", google_domain: "google.co.in", gl: "in", hl: "en", q: `${query} myntra` });
  // deno-lint-ignore no-explicit-any
  return (d.shopping_results ?? []).flatMap((r: any) => {
    const url = web(r.link) || web(r.product_link), image = web(r.thumbnail);
    return /myntra/i.test(r.source ?? "") && url && image && r.title ? [{ title: cut(r.title, 160), brand: "", price: rupees(r.extracted_price, r.price), url: affiliate(url), image, store: "Myntra" }] : [];
  });
}
