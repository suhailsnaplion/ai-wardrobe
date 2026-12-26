import { createClient } from "npm:@supabase/supabase-js@2.121.0";
import { assert, assertEquals, assertRejects } from "jsr:@std/assert@1";
import { found, look, outfits, person, startStack } from "./stack.ts";

const PORT = 54399, s = await startStack(PORT);
const days = ["2026-12-26", "2026-12-27", "2026-12-28"].map((date) => ({ date, weather: "Clear, 8 to 21°C" }));
let n = 0;
async function user() {
  const sb = createClient(`http://127.0.0.1:${PORT}`, "public", { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await sb.auth.signUp({ email: `u${++n}@example.com`, password: "password1" });
  if (error) throw error;
  const id = data.user!.id;
  const photo = async (hash = crypto.randomUUID()) => {
    const pid = crypto.randomUUID(), path = `${id}/${pid}.jpg`;
    const up = await sb.storage.from("wardrobe").upload(path, new Blob(["jpeg"]), { contentType: "image/jpeg" });
    if (up.error) throw up.error;
    const r = await sb.from("photos").insert({ id: pid, path, hash, width: 800, height: 640 });
    if (r.error) throw r.error;
    return pid;
  };
  const call = async (name: string, body: unknown) => {
    const r = await sb.functions.invoke(name, { body: body as any });
    if (r.error) throw new Error((await r.error.context.json()).error);
    return r.data;
  };
  const items = async () => (await sb.from("items").select("*").order("created_at")).data!;
  return { sb, id, photo, call, items };
}
const test = (name: string, fn: () => Promise<void>) => Deno.test({ name, fn, sanitizeOps: false, sanitizeResources: false });

test("a photo becomes catalogue items, once", async () => {
  const u = await user(), p = await u.photo();
  s.ai.answer = () => ({ people: [person(1)], items: look(0, { person_number: 1 }) });
  const before = s.ai.requests.length;
  assertEquals((await u.call("analyze-photo", { photo_id: p })).items, 3);
  const items = await u.items();
  assertEquals(items[0].tags, ["button-front", "long sleeve", "smart"]);
  assertEquals(items[0].box, { x: 0.1375, y: 0.1563, w: 0.225, h: 0.3438 });
  assert(!items[0].waiting);
  await u.call("analyze-photo", { photo_id: p });
  assertEquals(s.ai.requests.length, before + 1);
  const r = s.ai.requests.at(-1);
  assertEquals([r.model, r.store, r.text.format.strict], ["gpt-6.1-terra", false, true]);
});

test("nobody can see or change another person's things", async () => {
  const a = await user(), b = await user(), p = await a.photo();
  s.ai.answer = () => ({ people: [], items: look() });
  await a.call("analyze-photo", { photo_id: p });
  for (const t of ["photos", "items", "outfits", "wears", "wishlist"]) assertEquals((await b.sb.from(t).select("*")).data, []);
  assertEquals((await b.sb.from("profiles").select("*")).data!.map((x) => x.id), [b.id]);
  await assertRejects(() => b.call("analyze-photo", { photo_id: p }), Error, "no longer exists");
  assert((await b.sb.storage.from("wardrobe").download(`${a.id}/${p}.jpg`)).error);
  assert((await b.sb.storage.from("wardrobe").upload(`${a.id}/x.jpg`, new Blob(["x"]))).error);
  assert((await b.sb.from("wishlist").insert({ name: "x", user_id: a.id })).error);
  assert((await b.sb.from("items").insert({ photo_id: p, title: "x", category: "Shoes", box: {} })).error);
  assertEquals((await b.sb.from("items").delete().eq("photo_id", p).select()).data, []);
  assertEquals((await a.items()).length, 3);
  assert((await b.sb.from("ai_usage").select("*")).error);
  assert((await b.sb.rpc("claim_ai_call", { p_user: b.id, p_kind: "photo", p_user_limit: 9, p_total_limit: 9 })).error);
  const anon = createClient(`http://127.0.0.1:${PORT}`, "public", { auth: { persistSession: false } });
  assert((await anon.from("items").select("*")).error);
  assert((await anon.functions.invoke("suggest", { body: {} })).error);
});

test("two people wait for an answer; a likely repeat is only flagged", async () => {
  const u = await user();
  s.ai.answer = () => ({ people: [], items: [found()] });
  await u.call("analyze-photo", { photo_id: await u.photo() });
  const [first] = await u.items();
  s.ai.answer = () => ({ people: [person(1), person(2)], items: [found({ person_number: 1, same_as_number: 1, same_as_reason: "Same collar." }), found({ person_number: 2, same_as_number: 7 }), found({ person_number: 9 })] });
  await u.call("analyze-photo", { photo_id: await u.photo() });
  assert(JSON.stringify(s.ai.requests.at(-1).input).includes("1. Navy cotton shirt"));
  const later = (await u.items()).slice(1);
  assert(later.every((i) => i.waiting));
  assertEquals(later.map((i) => i.possible_duplicate_of), [first.id, null, null]);
  assertEquals(later[2].person_number, null);
});

test("the same file can't be added twice", async () => {
  const u = await user();
  await u.photo("same");
  await assertRejects(() => u.photo("same"));
});

test("failures are recorded, explained and can be retried", async () => {
  const u = await user(), p = await u.photo();
  s.ai.answer = () => Response.json({ error: { code: "insufficient_quota", message: "secret detail" } }, { status: 429 });
  await assertRejects(() => u.call("analyze-photo", { photo_id: p }), Error, "paused for now");
  const row = (await u.sb.from("photos").select("*").single()).data!;
  assertEquals([row.status, row.error], ["failed", "Our styling system is paused for now. Please try again later."]);
  s.ai.answer = () => ({ people: [], items: look() });
  assertEquals((await u.call("analyze-photo", { photo_id: p })).items, 3);
});

test("daily limits stop spending", async () => {
  Deno.env.set("DAILY_PHOTO_LIMIT", "1");
  const u = await user(), before = s.ai.requests.length;
  s.ai.answer = () => ({ people: [], items: look() });
  await u.call("analyze-photo", { photo_id: await u.photo() });
  const p = await u.photo();
  await assertRejects(() => u.call("analyze-photo", { photo_id: p }), Error, "today's limit");
  assertEquals(s.ai.requests.length, before + 1);
  Deno.env.delete("DAILY_PHOTO_LIMIT");
});

test("only real, wearable, different outfits get through", async () => {
  const u = await user();
  s.ai.answer = () => ({ people: [], items: look() });
  for (let i = 0; i < 2; i++) await u.call("analyze-photo", { photo_id: await u.photo() });
  const ids = (await u.items()).map((i) => i.id);
  await u.sb.from("wears").insert({ item_ids: ids.slice(0, 3) });
  let round = 0;
  // 1 top, 2 bottom, 3 shoes, 4 top, 5 bottom, 6 shoes
  s.ai.answer = () => round++ ? outfits([4, 5, 6], [1, 5, 3], [4, 2, 6], [4, 2, 3]) : outfits([1, 2, 3], [3, 2, 1], [1, 2], [1, 3], [1, 2, 99]);
  const r = await u.call("suggest", { kind: "occasion", request: "Dinner", days });
  assertEquals(r.outfits.length, 5);
  assertEquals(new Set(r.outfits.map((o: any) => [...o.item_ids].sort().join())).size, 5);
  assert(r.outfits.every((o: any) => o.item_ids.every((i: string) => ids.includes(i))));
  assert(s.ai.requests.at(-2).input[0].content[0].text.includes('"items":[1,2,3]'));
  await assertRejects(() => u.call("suggest", { kind: "occasion", request: " " }), Error, "what the outfit is for");
});

test("a plan fills all three days, and never suggests buying anything", async () => {
  const u = await user();
  s.ai.answer = () => ({ people: [], items: look() });
  for (let i = 0; i < 2; i++) await u.call("analyze-photo", { photo_id: await u.photo() });
  s.ai.answer = () => outfits([[1, 2, 3], 1], [[4, 5, 6], 1], [[1, 5, 3], 3], [1, 2, 6], [4, 2, 3], [4, 5, 3]);
  const r = await u.call("suggest", { kind: "plan", days });
  assertEquals(r.outfits.map((o: any) => o.for_date).filter(Boolean).sort(), days.map((d) => d.date));
  assert(!JSON.stringify(s.ai.requests.at(-1)).includes("missing_piece"));
});

test("the planner refuses clothes nobody wears together, and still fills every day", async () => {
  const u = await user(), photo = await u.photo();
  s.ai.answer = () => ({ people: [], items: look() });
  await u.call("analyze-photo", { photo_id: photo });
  const [base] = await u.items(), add = async (category: string, title: string, type: string, colour: string, occasion: string[]) => (await u.sb.from("items").insert({ photo_id: base.photo_id, box: base.box, category, title, type, colour, pattern: "Plain", occasion }).select().single()).data!.id;
  const polo = await add("Shirts and Tops", "Purple polo", "Polo shirt", "Purple", ["Casual"]), tux = await add("Jackets", "Black tuxedo", "Tuxedo jacket", "Black", ["Party"]);
  await add("Bottoms", "Blue jeans", "Jeans", "Blue", ["Casual"]);
  const order = (await u.items()).sort((a: any, b: any) => a.created_at < b.created_at ? -1 : 1).map((i: any) => i.id), n = (id: string) => order.indexOf(id) + 1;
  s.ai.answer = () => outfits([[n(polo), 2, 3, n(tux)], 1]);
  const r = await u.call("suggest", { kind: "plan", days });
  assertEquals(r.outfits.map((o: any) => o.for_date).filter(Boolean).sort(), days.map((d) => d.date));
  assert(r.outfits.every((o: any) => !o.item_ids.includes(tux)));
  assert(s.ai.requests.at(-1).input[0].content[0].text.includes("Rejected"));
});

test("accessories to skip are saved privately and kept out of new outfits", async () => {
  const u = await user(), other = await user();
  s.ai.answer = () => ({ people: [], items: look() });
  await u.call("analyze-photo", { photo_id: await u.photo() });
  const [base] = await u.items();
  const bangles = (await u.sb.from("items").insert({ photo_id: base.photo_id, box: base.box, category: "Accessories", title: "Gold bangles", type: "Bangles", colour: "Gold" }).select().single()).data!.id;
  const saved = await u.sb.from("profiles").update({ avoid: [{ what: "Bangles and bracelets", styles: [] }] }).eq("id", u.id).select().single();
  assertEquals(saved.data!.avoid, [{ what: "Bangles and bracelets", styles: [] }]);
  assertEquals((await other.sb.from("profiles").select("avoid").single()).data!.avoid, []);
  assert((await u.sb.from("profiles").update({ avoid: { not: "a list" } }).eq("id", u.id)).error);
  const before = s.ai.requests.length;
  s.ai.answer = () => outfits([1, 2, 3, 4]);
  const r = await u.call("suggest", { kind: "occasion", request: "Dinner", days });
  assertEquals(s.ai.requests.length - before, 2);            // asked once more, then taken out anyway
  assert(s.ai.requests.at(-1).input[0].content[0].text.includes("Accessories to skip: Bangles and bracelets (always)"));
  assert(r.outfits.length === 1 && r.outfits[0].item_ids.length === 3 && !r.outfits[0].item_ids.includes(bangles));
});

test("a woman's plan avoids poor pairings and doesn't repeat her jewellery", async () => {
  const u = await user();
  s.ai.answer = () => ({ people: [], items: look() });
  await u.call("analyze-photo", { photo_id: await u.photo() });
  const [base] = await u.items(), at = { photo_id: base.photo_id, box: base.box };
  await u.sb.from("items").delete().eq("photo_id", base.photo_id);
  await u.sb.from("profiles").update({ gender: "Woman", build: "Curvy" }).eq("id", u.id);
  for (const [category, type, colour] of [["Ethnic Wear", "Kurti", "pink"], ["Bottoms", "Skinny jeans", "blue"], ["Bottoms", "Palazzo trousers", "white"], ["Shoes", "Strappy sandals", "tan"], ["Accessories", "Bangles", "gold"], ["Shirts and Tops", "Crop top", "black"], ["Bottoms", "Maxi skirt", "white"], ["Jackets", "Denim jacket", "blue"]]) {
    await u.sb.from("items").insert({ ...at, category, type, colour, title: `${colour} ${type}` });
  }
  const names = (await u.items()).map((i) => i.type), n = (...x: string[]) => x.map((t) => names.indexOf(t) + 1);
  s.ai.answer = () => outfits(n("Kurti", "Skinny jeans", "Strappy sandals"), n("Crop top", "Maxi skirt", "Strappy sandals", "Denim jacket"), n("Kurti", "Palazzo trousers", "Strappy sandals", "Bangles"), n("Crop top", "Maxi skirt", "Strappy sandals", "Bangles"));
  const r = await u.call("suggest", { kind: "occasion", request: "Lunch", days }), got = r.outfits.map((o) => o.item_ids.length).sort();
  assert(JSON.stringify(s.ai.requests.at(-1).input).includes("Build: Curvy"));
  assertEquals(got, [3, 4]);                    // both bad pairings refused, and bangles only stay with the kurti
});

test("an outfit is pictured once, only for its owner, and again after a swap", async () => {
  const u = await user(), other = await user();
  s.ai.answer = () => ({ people: [], items: look() });
  for (let i = 0; i < 2; i++) await u.call("analyze-photo", { photo_id: await u.photo() });
  const ids = (await u.items()).map((i) => i.id);
  s.ai.answer = () => outfits([1, 2, 3]);
  const o = (await u.call("suggest", { kind: "occasion", request: "Dinner", days })).outfits[0];
  const images = ids.map((item_id) => ({ item_id, jpeg: "/9j/AAAA" })), ask = (more = {}) => u.call("try-on", { outfit_id: o.id, images, ...more });
  const looks = async () => (await s.db.query("select 1 from ai_usage where kind = 'look' and user_id = $1", [u.id])).rows.length;

  await assertRejects(() => other.call("try-on", { outfit_id: o.id, images }), Error, "no longer exists");
  await assertRejects(() => ask({ images: images.slice(0, 2) }), Error, "couldn't open");
  await assertRejects(() => ask({ images: ids.map((item_id) => ({ item_id, jpeg: "https://example.com/x" })) }), Error, "couldn't open");
  s.ai.answer = () => Response.json({ error: { code: "model_not_found", message: "OpenAI detail" } }, { status: 403 });
  await assertRejects(() => ask(), Error, "isn't switched on yet");
  assertEquals(await looks(), 0);                                  // a refused job isn't counted

  s.ai.answer = () => btoa("picture");
  assertEquals((await ask()).look_items, o.item_ids);
  const r = s.ai.requests.at(-1), n = s.ai.requests.length;
  assertEquals([r.images.length, r.store, r.output_format], [3, false, "jpeg"]);
  assert(r.prompt.includes("Image 1: Navy cotton shirt") && !("input_fidelity" in r));
  const file = `${u.id}/look-${o.id}.jpg`;
  assertEquals(await (await u.sb.storage.from("wardrobe").download(file)).data!.text(), "picture");
  assert((await other.sb.storage.from("wardrobe").download(file)).error);
  await ask();
  assertEquals(s.ai.requests.length, n);                           // already made
  assert(!r.prompt.includes("cm tall"));
  assertEquals((await u.sb.from("profiles").update({ gender: "Woman", height_cm: 165, build: "Curvy" }).eq("id", u.id)).error, null);
  assert((await u.sb.from("profiles").update({ height_cm: 900 }).eq("id", u.id)).error);
  assertEquals(s.ai.keys.at(-1), "Bearer test");                    // one key does everything by default
  Deno.env.set("OPENAI_IMAGE_API_KEY", "pictures");
  await ask({ again: true });
  assertEquals(s.ai.keys.at(-1), "Bearer pictures");
  s.ai.answer = () => outfits([4, 5, 6]);
  await u.call("suggest", { kind: "occasion", request: "Lunch", days });
  assertEquals(s.ai.keys.at(-1), "Bearer test");                    // everything else keeps the main key
  Deno.env.delete("OPENAI_IMAGE_API_KEY");
  s.ai.answer = () => btoa("picture");
  s.ai.requests.pop();
  assert(s.ai.requests.at(-1).prompt.includes("- About 165 cm tall, with a curvy build."));
  await u.sb.from("outfits").update({ item_ids: [ids[3], ids[1], ids[2]] }).eq("id", o.id);
  await ask();
  assertEquals([s.ai.requests.length, await looks()], [n + 2, 3]);

  // Failures of any kind are free.
  const made = async () => (await s.db.query("select status from ai_usage where kind = 'look' and user_id = $1 order by id", [u.id])).rows.map((r: any) => r.status);
  for (const bad of [() => "", () => Response.json({ error: { message: "x" } }, { status: 400 })]) {
    s.ai.answer = bad;
    await assertRejects(() => ask({ again: true }));
  }
  assertEquals(await made(), ["done", "done", "done", "failed", "failed"]);
  s.ai.answer = () => btoa("picture");
  await ask({ again: true });
  await ask({ again: true });
  const before = s.ai.requests.length, e: any = await ask({ again: true }).catch((x) => x);
  assert(e.message.includes("daily image-generation limit"));
  assertEquals(s.ai.requests.length, before);                      // refused before anything is paid for
  const st = await u.call("account", { task: "status" });
  assertEquals([st.quota.limit, st.quota.used, st.plan.id, st.upgrades.map((p: any) => p.id)], [5, 5, "standard", ["upgrade"]]);
  assert(Date.parse(st.quota.next_at) > Date.now() + 23 * 3600e3);

  // The owner can change the plan, or one person's limit, and it applies at once.
  await s.db.query("insert into user_limits (user_id, look_limit) values ($1, 6)", [u.id]);
  await ask({ again: true });
  await assertRejects(() => ask({ again: true }), Error, "daily image-generation limit");
  await s.db.query("update user_limits set look_limit = null, plan_id = 'upgrade' where user_id = $1", [u.id]);
  assertEquals((await u.call("account", { task: "status" })).quota.limit, 10);
  await ask({ again: true });
  // Pictures older than 24 hours stop counting.
  await s.db.query("update ai_usage set created_at = now() - interval '25 hours' where user_id = $1", [u.id]);
  assertEquals((await u.call("account", { task: "status" })).quota.used, 0);
});

test("two pictures asked for at once can't slip past the limit", async () => {
  const u = await user();
  await s.db.query("insert into user_limits (user_id, look_limit) values ($1, 1)", [u.id]);
  const claim = async () => (await s.db.query("select claim_look($1, 50) as r", [u.id])).rows[0] as any;
  const [a, b] = await Promise.all([claim(), claim()]);
  assertEquals([a, b].filter((x) => x.r.id).length, 1);
  assertEquals([a, b].find((x) => x.r.refused)!.r.refused, "limit");
  await s.db.query("update ai_usage set created_at = now() - interval '6 minutes' where user_id = $1", [u.id]);
  assert((await claim()).r.id);                                    // a crashed one frees its place
});

test("an upgrade request is saved once, emailed to the owner, and changes nothing by itself", async () => {
  const u = await user(), v = await user();
  await u.sb.from("profiles").update({ name: "Asha" }).eq("id", u.id);
  for (const t of ["plans", "user_limits", "upgrade_requests"]) {
    assert((await u.sb.from(t).select("*")).error, t);
    assert((await u.sb.from(t).insert({ user_id: u.id })).error, t);
  }
  assert((await u.sb.rpc("claim_look", { p_user: u.id, p_total_limit: 999 })).error);
  assert((await u.sb.rpc("look_quota", { p_user: v.id })).error);
  await assertRejects(() => u.call("account", { task: "upgrade", plan: "standard" }), Error, "isn't available");

  s.ai.mail.length = 0;
  assert((await u.call("account", { task: "upgrade" })).asked.created_at);     // saved even with no email set up
  assertEquals(s.ai.mail.length, 0);
  Deno.env.set("ADMIN_EMAIL", "owner@example.com");
  Deno.env.set("RESEND_API_KEY", "test");
  await u.call("account", { task: "upgrade", plan: "upgrade", email: "fake@example.com", name: "Fake" });
  await u.call("account", { task: "upgrade" });
  Deno.env.delete("ADMIN_EMAIL");
  Deno.env.delete("RESEND_API_KEY");
  assertEquals(s.ai.mail.length, 1);
  const m = s.ai.mail[0], rows = (await s.db.query("select * from upgrade_requests where user_id = $1", [u.id])).rows as any[];
  assertEquals([m.to, m.reply_to], [["owner@example.com"], rows[0].email]);
  for (const x of ["Name: Asha", rows[0].email, "Current limit: 5", "Upgrade plan, Around ₹299", "India time"]) assert(m.text.includes(x), x);
  assert(!m.text.includes("fake@example.com") && !m.text.includes("Fake"));
  assertEquals([rows.length, rows[0].name, rows[0].current_limit, Boolean(rows[0].emailed_at)], [1, "Asha", 5, true]);
  const st = await u.call("account", { task: "status" });
  assertEquals([st.quota.limit, st.asked.requested_plan], [5, "upgrade"]);
  assertEquals((await v.call("account", { task: "status" })).asked, null);
});

test("every Amazon link carries one tag, and no other link is touched", async () => {
  const read = (p: string) => Deno.readTextFile(new URL("../" + p, import.meta.url));
  assertEquals(await read("docs/js/links.js"), await read("supabase/functions/_shared/links.js"));
  const { tagLink, amazonProduct } = await import("../docs/js/links.js");
  const t = (a: string) => tagLink(a, "modo-21");
  assertEquals(t("https://www.amazon.in/dp/B0ABCDEF12"), "https://www.amazon.in/dp/B0ABCDEF12?tag=modo-21");
  assertEquals(t("https://www.amazon.in/dp/B0ABCDEF12/ref=sr_1_1?tag=other-21&Tag=x&linkCode=ll1&ascsubtag=z&th=1#a"), "https://www.amazon.in/dp/B0ABCDEF12?th=1&tag=modo-21#a");
  assertEquals(t(t("https://www.amazon.in/s?k=navy+shirt")), "https://www.amazon.in/s?k=navy+shirt&tag=modo-21");
  assertEquals(new URL(t("https://amzn.to/abc")).searchParams.get("tag"), "modo-21");
  for (const other of ["https://www.myntra.com/a?tag=1", "https://amazon.in.evil.com/dp/B0ABCDEF12", "https://notamazon.in/x", "", "nonsense"]) assertEquals(t(other), other);
  assertEquals(tagLink("https://www.amazon.in/dp/B0ABCDEF12", ""), "https://www.amazon.in/dp/B0ABCDEF12");
  assertEquals(amazonProduct("https://www.amazon.in/Some-Shirt/dp/B0ABCDEF12/ref=x?tag=other-21"), "https://www.amazon.in/dp/B0ABCDEF12");
  const u = await user();
  Deno.env.set("AMAZON_AFFILIATE_TAG", "modo-21");
  s.ai.web = (to: string) => to === "https://amzn.to/abc" ? new Response(null, { status: 301, headers: { location: "https://www.amazon.in/Navy-Cotton-Shirt/dp/B0ABCDEF12?tag=other-21" } }) : null;
  const long = await u.call("check-product", { url: "https://www.amazon.in/Navy-Cotton-Shirt/dp/B0ABCDEF12/ref=x?tag=other-21" });
  const short = await u.call("check-product", { url: "https://amzn.to/abc" });
  s.ai.web = () => null;
  const tag = (await u.call("account", { task: "status" })).amazon_tag;
  Deno.env.delete("AMAZON_AFFILIATE_TAG");
  assertEquals([long.url, short.url, tag], ["https://www.amazon.in/dp/B0ABCDEF12?tag=modo-21", "https://www.amazon.in/dp/B0ABCDEF12?tag=modo-21", "modo-21"]);
});

test("engine outfits get notes once saved, only for clothes the person owns", async () => {
  const u = await user(), other = await user();
  s.ai.answer = () => ({ people: [], items: look() });
  for (let i = 0; i < 2; i++) await u.call("analyze-photo", { photo_id: await u.photo() });
  const ids = (await u.items()).map((i) => i.id), a = [ids[0], ids[1], ids[2]], b = [ids[3], ids[4], ids[5]];
  s.ai.answer = () => ({ outfits: [{ number: 1, title: "Navy Ease", style: "Calm.", occasions: ["Office", "Office", "Date"], adjust: -90, wearable: true }, { number: 2, title: "No", style: "No.", occasions: [], adjust: 0, wearable: false }, { number: 9, title: "x", style: "x", occasions: [], adjust: 0, wearable: true }] });
  const combos = [{ ids: a, score: 80 }, { ids: b, score: 75 }];
  const { outfits: made } = await u.call("stylist", { task: "combos", combos });
  assertEquals(made.map((o: any) => [o.kind, o.score, o.occasions]), [["combo", 55, ["Office", "Date"]], ["combo", 0, ["Casual"]]]);
  await assertRejects(() => other.call("stylist", { task: "combos", combos }), Error, "no longer in your catalogue");
  await assertRejects(() => u.call("stylist", { task: "delete" }), Error, "Unknown");
  // Everyday suggestions aren't told to avoid what the engine listed.
  s.ai.answer = () => outfits([1, 2, 3]);
  await u.call("suggest", { kind: "occasion", request: "Dinner", days });
  assert(s.ai.requests.at(-2).input[0].content[0].text.includes("avoid repeating: []") || s.ai.requests.at(-1).input[0].content[0].text.includes("avoid repeating: []"));
});

const GAP = { name: "Olive overshirt", category: "Jackets", type: "Overshirt", colour: "Olive", pattern: "Plain", fabric: "Cotton", style: "Boxy", season: ["Winter"], occasion: ["Casual"], reason: "Layers well.", search: "men olive overshirt" };
test("a gap report is private, and real products are looked up once a week", async () => {
  const u = await user(), other = await user();
  s.ai.answer = () => ({ people: [], items: look() });
  await u.call("analyze-photo", { photo_id: await u.photo() });
  await assertRejects(() => u.call("stylist", { task: "gaps" }), Error, "few more clothes");
  await u.call("analyze-photo", { photo_id: await u.photo() });
  s.ai.answer = () => ({ summary: "Solid.", strengths: ["Neutrals"], gaps: [GAP, { ...GAP, category: "Hats" }] });
  const r = await u.call("stylist", { task: "gaps" }), gap_id = r.gaps[0].id;
  assertEquals(r.gaps.length, 1);
  assertEquals((await other.sb.from("gap_reports").select("*")).data, []);
  await assertRejects(() => other.call("shop", { gap_id }), Error, "no longer in your analysis");

  const off = await u.call("shop", { gap_id });
  assertEquals([off.live, off.products.length, off.links.map((l: any) => new URL(l.url).hostname)], [false, 0, ["www.myntra.com", "www.amazon.in"]]);
  let searches = 0;
  Deno.env.set("SERPAPI_KEY", "k");
  Deno.env.set("AMAZON_AFFILIATE_TAG", "modo-21");
  s.ai.web = (to) => {
    searches++;
    return Response.json(to.includes("engine=amazon")
      ? { organic_results: [{ asin: "B0ABCDEF12", title: "Olive Overshirt", thumbnail: "https://m.media-amazon.com/a.jpg", price: "₹1,499", extracted_price: 1499 }, { asin: "bad", title: "x", thumbnail: "https://m.media-amazon.com/b.jpg" }] }
      : { shopping_results: [{ title: "Roadster Overshirt", source: "Myntra", product_link: "https://www.google.com/x", thumbnail: "https://encrypted-tbn0.gstatic.com/x", price: "₹999" }, { title: "Elsewhere", source: "eBay", product_link: "https://e.com", thumbnail: "https://x.gstatic.com/y" }] });
  };
  const on = await u.call("shop", { gap_id });
  assertEquals(on.products.map((p: any) => [p.store, p.price]), [["Myntra", 999], ["Amazon", 1499]]);
  assertEquals(on.products[1].url, "https://www.amazon.in/dp/B0ABCDEF12?tag=modo-21");
  assert(on.paid && !JSON.stringify(on).includes("api_key"));
  await u.call("shop", { gap_id });
  assertEquals(searches, 2);                                       // the second visit used the saved results
  for (const k of ["SERPAPI_KEY", "AMAZON_AFFILIATE_TAG"]) Deno.env.delete(k);
  s.ai.web = () => null;
});

test("a product is checked from a link or a picture, and stays out of the wardrobe", async () => {
  const u = await user(), other = await user();
  await assertRejects(() => u.call("check-product", { url: "https://evil.example/a" }), Error, "add a screenshot");
  for (const bad of ["http://www.myntra.com/a", "https://www.myntra.com.evil.com/a", "https://user@www.myntra.com/a", "https://www.myntra.com:8080/a", "https://169.254.169.254/"]) await assertRejects(() => u.call("check-product", { url: bad }));
  const blocked = await u.call("check-product", { url: "https://www.myntra.com/shirts/roadster/roadster-men-navy-shirt/123/buy" });
  assertEquals([blocked.image, blocked.title, blocked.store], [null, "roadster men navy shirt", "Myntra"]);
  const asked: string[] = [];
  s.ai.web = (to) => {
    asked.push(to);
    if (to === "https://www.snitch.com/products/x") return new Response(null, { status: 302, headers: { location: "/products/navy" } });
    if (to === "https://www.snitch.com/products/away") return new Response(null, { status: 302, headers: { location: "https://internal.example/secret" } });
    if (to.endsWith("/navy")) return new Response(`<meta property="og:title" content="Navy &amp; Co Shirt"><script type="application/ld+json">{"@type":"Product","name":"Navy Shirt","image":["https://cdn.shopify.com/n.jpg"],"brand":{"name":"Snitch"},"offers":{"price":"1299.00"}}</script>`, { headers: { "content-type": "text/html" } });
    if (to.endsWith("/n.jpg")) return new Response("pic", { headers: { "content-type": "image/jpeg" } });
    return null;
  };
  const f = await u.call("check-product", { url: "https://www.snitch.com/products/x" });
  assertEquals([f.title, f.brand, f.price, f.image], ["Navy Shirt", "Snitch", 1299, "data:image/jpeg;base64," + btoa("pic")]);
  assertEquals((await u.call("check-product", { url: "https://www.snitch.com/products/away" })).image, null);
  assert(!asked.some((a) => a.includes("internal")));             // never follows a link off to somewhere else
  s.ai.web = () => null;

  const id = crypto.randomUUID(), file = `${u.id}/product-${id}`, body = { product_id: id, width: 800, height: 640, url: "https://www.snitch.com/products/x", price: 1299 };
  await assertRejects(() => u.call("check-product", body), Error, "didn't arrive");
  await u.sb.storage.from("garments").upload(file, new Blob(["jpeg"]), { contentType: "image/jpeg" });
  assert((await other.sb.storage.from("garments").download(file)).error);
  const seen = { is_clothing: true, title: "Navy shirt", brand: null, price: 5, description: "A shirt.", category: "Shirts and Tops", type: "Shirt", colour: "Navy", pattern: "Plain", fabric: "Cotton", season: [], occasion: ["Casual"], tags: ["navy"], box: { x1: 80, y1: 64, x2: 720, y2: 576 } };
  s.ai.answer = () => ({ ...seen, is_clothing: false });
  await assertRejects(() => u.call("check-product", body), Error, "couldn't find clothes");
  s.ai.answer = () => seen;
  const p = await u.call("check-product", body);
  assertEquals([p.price, p.store, p.status, p.box], [1299, "Snitch", "checked", { x: .1, y: .1, w: .8, h: .8 }]);
  await assertRejects(() => u.call("check-product", body), Error, "already been checked");
  assertEquals((await other.sb.from("products").select("*")).data, []);
  assertEquals(await u.items(), []);                               // a checked product is never a wardrobe item
  s.ai.answer = () => ({ headline: "Skip this one", explanation: "You have two.", better_idea: "An overshirt." });
  const facts = { call: "skip", score: 30, combos: 4, goes_with: 3, similar: 2, similar_ids: ["x"], key: "k" };
  assertEquals((await u.call("stylist", { task: "advice", product_id: id, facts })).advice.call, "skip");
  await assertRejects(() => other.call("stylist", { task: "advice", product_id: id, facts }), Error, "no longer in your history");
  assert((await u.sb.from("products").update({ url: "javascript:alert(1)" }).eq("id", id)).error);
});

test("cleaned-up pictures stay private and go when their item goes", async () => {
  const u = await user(), other = await user();
  s.ai.answer = () => ({ people: [], items: look() });
  await u.call("analyze-photo", { photo_id: await u.photo() });
  const [i] = await u.items(), row = { item_id: i.id, path: `${u.id}/item-${i.id}`, width: 10, height: 10, clean: true };
  assertEquals((await u.sb.from("cutouts").upsert(row)).error, null);
  assertEquals((await u.sb.from("cutouts").upsert({ ...row, clean: false })).error, null);
  assert((await u.sb.from("cutouts").upsert({ ...row, path: `${other.id}/item-${i.id}` })).error);
  assert((await other.sb.from("cutouts").insert({ ...row, path: `${other.id}/item-${i.id}` })).error);
  assertEquals((await other.sb.from("cutouts").select("*")).data, []);
  await u.sb.from("items").delete().eq("id", i.id);
  assertEquals((await u.sb.from("cutouts").select("*")).data, []);
});

const until = async (done: () => Promise<boolean>) => { for (let i = 0; i < 80; i++) { if (await done()) return; await new Promise((r) => setTimeout(r, 25)); } throw new Error("never finished"); };

test("photos are read one after another by the server, with nobody waiting", async () => {
  const u = await user();
  let now = 0, most = 0;
  s.ai.answer = async () => { most = Math.max(most, ++now); await new Promise((r) => setTimeout(r, 40)); now--; return { people: [], items: [found()] }; };
  for (let i = 0; i < 3; i++) await u.photo();
  const status = async () => (await u.sb.from("photos").select("status")).data!.map((p) => p.status);
  assertEquals(await u.call("analyze-photo", { task: "queue" }), { reading: true });       // answers at once
  assertEquals(await u.call("analyze-photo", { task: "queue" }), { reading: true });       // asking twice changes nothing
  await until(async () => (await status()).every((x) => x === "done"));
  assertEquals([most, (await u.items()).length], [1, 3]);
  assertEquals(await u.call("analyze-photo", { task: "queue" }), { reading: false });
  // One that can't be read doesn't hold up the next.
  let first = true;
  s.ai.answer = () => { if (first) { first = false; return new Response("{}", { status: 500 }); } return { people: [], items: [found()] }; };
  await u.photo(); await u.photo();
  await u.call("analyze-photo", { task: "queue" });
  await until(async () => (await status()).every((x) => ["done", "failed"].includes(x)));
  assertEquals((await status()).filter((x) => x === "failed").length, 1);
});

test("an outfit is restyled from its owner's words, and that is remembered", async () => {
  const u = await user(), other = await user();
  s.ai.answer = () => ({ people: [], items: [found(), found({ title: "White linen shirt", colour: "White" }), ...look().slice(1), found({ title: "Grey trousers", category: "Bottoms", type: "Trousers", colour: "Grey" })] });
  await u.call("analyze-photo", { photo_id: await u.photo() });
  const items = await u.items(), id = (t: string) => items.find((i) => i.title.startsWith(t)).id, at = (t: string) => items.findIndex((i) => i.title.startsWith(t)) + 1;
  const low = items.find((i) => i.category === "Bottoms" && !i.title.startsWith("Grey")), shoes = items.find((i) => i.category === "Shoes"), n = (i: any) => items.indexOf(i) + 1;
  const o = (await u.sb.from("outfits").insert({ batch: crypto.randomUUID(), kind: "plan", title: "Old", reason: "Old.", item_ids: [id("Navy"), low.id, shoes.id], feedback: "down" }).select().single()).data!;
  const ask = { kind: "revise", outfit_id: o.id, replace: [id("Navy")], reasons: ["Softer colours"], note: "Tuck the shirt in" };
  await assertRejects(() => other.call("suggest", ask), Error, "no longer exists");
  await assertRejects(() => u.call("suggest", { kind: "revise", outfit_id: o.id }), Error, "Tell us what");
  let tries = 0;
  s.ai.answer = () => ({ outfit: { title: "Lighter", reason: "Softer.", occasion: "Casual", item_numbers: [tries++ ? at("White") : at("Navy"), n(low), n(shoes)] }, asked_for_it: false, reply: "Swapped in your white shirt.", wear: "shirt tucked in", learned: ["Prefers lighter tops"] });
  const r = await u.call("suggest", ask);
  assertEquals([tries, r.outfit.item_ids, r.outfit.feedback, r.outfit.wear], [2, [id("White"), low.id, shoes.id], null, "shirt tucked in"]);
  assert(JSON.stringify(s.ai.requests.at(-1).input).includes("kept a piece they wanted replaced"));
  // Next suggestions, notes and pictures all hear about it.
  s.ai.answer = () => outfits([at("White"), n(low), n(shoes)]);
  await u.call("suggest", { kind: "occasion", request: "Lunch", days });
  assert(JSON.stringify(s.ai.requests.at(-1).input).includes("Prefers lighter tops"));
  s.ai.answer = () => btoa("jpeg");
  const images = r.outfit.item_ids.map((item_id: string) => ({ item_id, jpeg: "/9j/AAAA" }));
  await u.call("try-on", { outfit_id: o.id, images });
  assert(s.ai.requests.at(-1).prompt.includes("shirt tucked in") && !s.ai.requests.at(-1).prompt.includes("Prefers lighter tops"));   // taste picks outfits, never what a picture shows
  await u.call("try-on", { outfit_id: o.id, images, again: true, note: "Roll the sleeves" });
  assert(s.ai.requests.at(-1).prompt.includes("Roll the sleeves"));
  const row = (await u.sb.from("outfits").select("*").eq("id", o.id).single()).data!;
  assertEquals([row.wear, row.look_started, row.look_items], ["Roll the sleeves", null, row.item_ids]);
  assertEquals((await u.sb.from("outfit_feedback").select("*")).data!.length, 2);
  assertEquals((await other.sb.from("outfit_feedback").select("*")).data, []);
  assert((await other.sb.from("outfit_feedback").insert({ user_id: u.id, note: "x" })).error);
  // A picture already on its way isn't paid for twice.
  await u.sb.from("outfits").update({ look_started: new Date().toISOString() }).eq("id", o.id);
  await assertRejects(() => u.call("try-on", { outfit_id: o.id, images, again: true }), Error, "already being made");
});

test("a model picture only ever shows the owner's real clothes", async () => {
  const u = await user();
  s.ai.answer = () => ({ people: [], items: look(0, { colour: "White", title: "White shirt" }) });
  await u.call("analyze-photo", { photo_id: await u.photo() });
  const ids = (await u.items()).map((i) => i.id), usual = s.ai.check;
  const add = async () => (await u.sb.from("outfits").insert({ batch: crypto.randomUUID(), kind: "plan", title: "White", reason: "Plain.", item_ids: ids }).select().single()).data!;
  const ask = (o: any, more = {}) => u.call("try-on", { outfit_id: o.id, images: ids.map((item_id) => ({ item_id, jpeg: "/9j/AAAA" })), ...more });
  const row = async (o: any) => (await u.sb.from("outfits").select("*").eq("id", o.id).single()).data!;
  const uses = async () => (await s.db.query("select status from ai_usage where kind = 'look' and user_id = $1 order by id", [u.id])).rows.map((r: any) => r.status);
  // What someone once asked of another outfit never reaches a picture, or any later suggestion.
  await u.sb.from("outfit_feedback").insert([{ kind: "picture", note: "replace the shirt with black shirt" }, { kind: "change", note: "Can you replace the white shirt with black shirt?" }]);
  s.ai.answer = () => btoa("good");
  const one = await add();
  await ask(one);
  assert(!/black shirt/i.test(s.ai.requests.at(-1).prompt));
  assertEquals((s.ai.checks.at(-1).input[0].content as any[]).filter((c) => c.type === "input_image").length, 4);     // the picture and all three pieces
  s.ai.answer = () => outfits([1, 2, 3]);
  await u.call("suggest", { kind: "occasion", request: "Lunch", days });
  assert(!/black shirt/i.test(JSON.stringify(s.ai.requests.at(-1).input)));

  // A black shirt instead of the white one: made again, with the mistake spelled out.
  const black = (b: any) => { const r = usual(b); return r.items ? { ...r, items: r.items.map((i: any) => i.number === 1 ? { ...i, seen: "black shirt", same_colour: "no" } : i) } : r; };
  let n = 0;
  s.ai.answer = () => btoa("picture " + ++n);
  s.ai.check = (b) => n === 1 ? black(b) : usual(b);
  const two = await add();
  await ask(two);
  assertEquals(n, 2);
  assert(s.ai.requests.at(-1).prompt.includes("White shirt must be White, but the picture showed black shirt"));
  assertEquals(await (await u.sb.storage.from("wardrobe").download(`${u.id}/look-${two.id}.jpg`)).data!.text(), "picture 2");
  // Still wrong, or with something added: never shown, and never counted.
  for (const bad of [black, (b: any) => ({ ...usual(b), added: ["black jacket"] })]) {
    s.ai.check = bad;
    const o = await add();
    await assertRejects(() => ask(o), Error, "didn't match your real clothes");
    assertEquals([(await row(o)).look_items, (await row(o)).look_started], [null, null]);
    assert((await u.sb.storage.from("wardrobe").download(`${u.id}/look-${o.id}.jpg`)).error);
  }
  assertEquals(await uses(), ["done", "done", "failed", "failed"]);

  // A note can't bring in clothes they don't own, whether typed now or saved earlier.
  s.ai.check = (b) => b.text.format.name === "wearing_note" ? { how: null, changes_clothes: true } : usual(b);
  const made = n;
  await assertRejects(() => ask(one, { again: true, note: "replace the shirt with black shirt" }), Error, "only use pieces you own");
  assertEquals([n, (await uses()).length], [made, 4]);
  await s.db.query("update outfits set wear = 'replace the shirt with black shirt' where id = $1", [one.id]);
  await ask(one, { again: true });
  assert(!/black shirt/i.test(s.ai.requests.at(-1).prompt));
  s.ai.check = usual;
});

test("nothing shown to users names the AI provider", async () => {
  for (const f of ["index.html", "js/app.js", "js/views.js", "js/api.js", "js/config.js", "js/style.js", "js/engine.js", "js/garments.js", "js/links.js", "js/cutout-worker.js"]) {
    assert(!/open ?ai|gpt/i.test(await Deno.readTextFile(new URL("../docs/" + f, import.meta.url))), f);
  }
  for (const f of ["_shared/common", "analyze-photo/index", "suggest/index", "try-on/index", "stylist/index", "shop/index", "check-product/index", "account/index", "_shared/shops"]) {
    const code = await Deno.readTextFile(new URL(`../supabase/functions/${f}.ts`, import.meta.url));
    for (const m of code.matchAll(/new Problem\((.*)/g)) assert(!/open ?ai|gpt/i.test(m[1]), m[1]);
  }
});

test("deleting an account removes its photos and rows", async () => {
  const u = await user();
  s.ai.answer = () => ({ people: [], items: look() });
  await u.call("analyze-photo", { photo_id: await u.photo() });
  await u.sb.storage.from("garments").upload(`${u.id}/item-x`, new Blob(["x"]), { contentType: "image/webp" });
  await assertRejects(() => u.call("delete-account", {}), Error, "confirm");
  await u.call("delete-account", { confirm: "DELETE" });
  assert(![...s.files.keys()].some((k) => k.startsWith(u.id)));
  assertEquals((await s.db.query("select 1 from items where user_id = $1", [u.id])).rows.length, 0);
});

Deno.test({ name: "stop", fn: () => s.stop(), sanitizeOps: false, sanitizeResources: false });
