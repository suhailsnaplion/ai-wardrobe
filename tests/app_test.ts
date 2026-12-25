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

test("a plan fills all three days and saves the missing piece", async () => {
  const u = await user();
  s.ai.answer = () => ({ people: [], items: look() });
  for (let i = 0; i < 2; i++) await u.call("analyze-photo", { photo_id: await u.photo() });
  s.ai.answer = () => outfits([[1, 2, 3], 1], [[4, 5, 6], 1], [[1, 5, 3], 3], [1, 2, 6], [4, 2, 3], [4, 5, 3]);
  const r = await u.call("suggest", { kind: "plan", days });
  assertEquals(r.outfits.map((o: any) => o.for_date).filter(Boolean).sort(), days.map((d) => d.date));
  const { data } = await u.sb.from("profiles").select("missing_piece").single();
  assertEquals(data!.missing_piece.goes_with.length, 2);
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

  Deno.env.set("DAILY_LOOK_LIMIT", "3");
  await assertRejects(() => ask({ again: true }), Error, "today's limit");
  Deno.env.delete("DAILY_LOOK_LIMIT");
});

test("nothing shown to users names the AI provider", async () => {
  for (const f of ["index.html", "js/app.js", "js/views.js", "js/api.js", "js/config.js"]) {
    assert(!/open ?ai|gpt/i.test(await Deno.readTextFile(new URL("../docs/" + f, import.meta.url))), f);
  }
  for (const f of ["_shared/common", "analyze-photo/index", "suggest/index", "try-on/index"]) {
    const code = await Deno.readTextFile(new URL(`../supabase/functions/${f}.ts`, import.meta.url));
    for (const m of code.matchAll(/new Problem\((.*)/g)) assert(!/open ?ai|gpt/i.test(m[1]), m[1]);
  }
});

test("deleting an account removes its photos and rows", async () => {
  const u = await user();
  s.ai.answer = () => ({ people: [], items: look() });
  await u.call("analyze-photo", { photo_id: await u.photo() });
  await assertRejects(() => u.call("delete-account", {}), Error, "confirm");
  await u.call("delete-account", { confirm: "DELETE" });
  assert(![...s.files.keys()].some((k) => k.startsWith(u.id)));
  assertEquals((await s.db.query("select 1 from items where user_id = $1", [u.id])).rows.length, 0);
});

Deno.test({ name: "stop", fn: () => s.stop(), sanitizeOps: false, sanitizeResources: false });
