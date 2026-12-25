// Finds real products for one wardrobe gap. Results are kept for a week so searches aren't wasted.
import { claim, ok, Problem, serve } from "../_shared/common.ts";
import { affiliate, amazonTag, canSearch, type Found, onAmazon, onMyntra, searchLinks } from "../_shared/shops.ts";

serve(async ({ admin, userId, body }) => {
  const report = ok(await admin.from("gap_reports").select("gaps").eq("user_id", userId).maybeSingle());
  const gap = (report?.gaps ?? []).find((g: { id: string }) => g.id === body.gap_id);
  if (!gap) throw new Problem("That suggestion is no longer in your analysis. Please run it again.", 404);
  const budget = ok(await admin.from("profiles").select("budget").eq("id", userId).single())?.budget ?? null;
  const links = searchLinks(gap.search || gap.name, budget);
  const paid = Boolean(amazonTag() || Deno.env.get("MYNTRA_AFFILIATE_PREFIX"));
  if (!canSearch()) return { products: [], links, live: false, paid };
  if (gap.found && Date.now() - Date.parse(gap.found_at) < 7 * 86_400_000) return { products: gap.found.map((x: Found) => ({ ...x, url: x.store === "Amazon" ? affiliate(x.url) : x.url })), links, live: true, paid };

  await claim(admin, userId, "shop");
  const [a, m] = await Promise.all([onAmazon(gap.search || gap.name), onMyntra(gap.search || gap.name)]);
  const products = [...m.slice(0, 12), ...a.slice(0, 12)];
  // Read again before saving, in case another search finished meanwhile.
  const now = ok(await admin.from("gap_reports").select("gaps").eq("user_id", userId).single());
  if (products.length) {
    ok(await admin.from("gap_reports").update({
      gaps: (now?.gaps ?? []).map((g: { id: string }) => g.id === gap.id ? { ...g, found: products, found_at: new Date().toISOString() } : g),
    }).eq("user_id", userId));
  }
  return { products, links, live: true, paid };
});
