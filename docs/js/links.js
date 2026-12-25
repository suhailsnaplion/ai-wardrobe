// The one place Amazon links get their affiliate tag. The website and the server both use this file.
// docs/js/links.js is an exact copy (a test checks that), because the site can only serve files inside docs.
const AMAZON = /^(?:[a-z0-9-]+\.)*amazon\.(?:in|com|ca|de|fr|it|es|nl|se|pl|sg|ae|sa|eg|cn|co\.uk|co\.jp|com\.au|com\.br|com\.mx|com\.tr|com\.be)$/;
const SHORT = /^(?:www\.)?(?:amzn\.(?:in|to|eu|com|asia)|a\.co)$/;
// Anything here credits a sale to someone, so an old value must never sit beside ours.
const CREDIT = new Set(["tag", "associatetag", "ascsubtag", "asc_campaign", "asc_refurl", "asc_source", "linkcode", "linkid", "camp", "creative", "creativeasin", "ref", "ref_"]);

const open = (address) => { try { const u = new URL(address); return u.protocol === "https:" || u.protocol === "http:" ? u : null; } catch { return null; } };
export const isAmazon = (address) => { const u = open(address); return Boolean(u && (AMAZON.test(u.hostname) || SHORT.test(u.hostname))); };
/** Shortened Amazon addresses forward somewhere else, so a tag added to one is not dependable. */
export const isShort = (address) => { const u = open(address); return Boolean(u && SHORT.test(u.hostname)); };

/** Any Amazon address with our tag and nobody else's. Every other address comes back exactly as it was. */
export function tagLink(address, tag) {
  if (!tag || !isAmazon(address)) return address;
  const u = open(address);
  u.protocol = "https:";
  for (const k of [...u.searchParams.keys()]) if (CREDIT.has(k.toLowerCase())) u.searchParams.delete(k);
  u.pathname = u.pathname.replace(/\/ref=[^/]*/g, "");
  u.searchParams.set("tag", tag);
  return u.href;
}
/** The plain address of an Amazon product, without the tracking that shared links carry. */
export function amazonProduct(address) {
  const u = open(address), id = u && AMAZON.test(u.hostname) ? u.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?=\/|$)/i)?.[1] : null;
  return id ? `https://${u.hostname}/dp/${id.toUpperCase()}` : null;
}
