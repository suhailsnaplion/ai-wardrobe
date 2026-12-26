import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.121.0";

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("SITE_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

/** An error whose message is safe and useful to show the user. */
export class Problem extends Error {
  /** `more` is sent along with the message, for the page to act on. */
  constructor(message: string, public status = 400, public more: Record<string, unknown> = {}) {
    super(message);
  }
}

function serverKey(): string {
  const named = Deno.env.get("SUPABASE_SECRET_KEYS");      // current projects
  if (named) {
    const key = JSON.parse(named).default;
    if (key) return key;
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;       // older projects
}

export type Ctx = { admin: SupabaseClient; userId: string; email: string; body: Record<string, unknown>; again: (body: Record<string, unknown>) => Promise<unknown> };

/** Keeps a job going on the server even if the person closes the page. */
export function later<T>(job: Promise<T>): Promise<T> {
  // deno-lint-ignore no-explicit-any
  const edge = (globalThis as any).EdgeRuntime;
  edge?.waitUntil(job.then(() => {}, () => {}));
  return job;
}

/** Handles CORS, checks who is calling, and turns errors into tidy replies. */
export function serve(work: (ctx: Ctx) => Promise<unknown>) {
  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: cors });
    try {
      if (req.method !== "POST") throw new Problem("Use POST.", 405);
      // This client skips the row rules, so every query below must filter by userId.
      const admin = createClient(Deno.env.get("SUPABASE_URL")!, serverKey(), {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
      const { data } = token ? await admin.auth.getUser(token) : { data: { user: null } };
      if (!data.user) throw new Problem("Please log in again.", 401);
      const body = await req.json().catch(() => ({}));
      return reply(await work({ admin, userId: data.user.id, email: data.user.email ?? "", body: body && typeof body === "object" ? body : {},
        // Calls this same function once more as the same person, for work that comes in many small pieces.
        again: (next) => fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/${new URL(req.url).pathname.split("/").filter(Boolean).pop()}`, {
          method: "POST", body: JSON.stringify(next),
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, apikey: req.headers.get("apikey") ?? "" },
        }).then((r) => r.body?.cancel()),
      }));
    } catch (e) {
      if (e instanceof Problem) return reply({ ...e.more, error: e.message }, e.status);
      console.error(e);
      return reply({ error: "Something went wrong on our side. Please try again." }, 500);
    }
  });
}

/** Throws on a database error, otherwise returns the data. */
export function ok<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw r.error;
  return r.data;
}

const limit = (name: string, fallback: number) => Number(Deno.env.get(name)) || fallback;

export type Kind = "photo" | "suggest" | "style" | "product" | "shop";
export async function claim(admin: SupabaseClient, userId: string, kind: Kind): Promise<number> {
  const mine = {
    photo: limit("DAILY_PHOTO_LIMIT", 60), suggest: limit("DAILY_SUGGEST_LIMIT", 20),
    style: limit("DAILY_STYLE_LIMIT", 40), product: limit("DAILY_PRODUCT_LIMIT", 20), shop: limit("DAILY_SHOP_LIMIT", 12),
  };
  const all = { shop: limit("DAILY_TOTAL_SHOP_LIMIT", 30) } as Partial<Record<Kind, number>>;
  const id = ok(await admin.rpc("claim_ai_call", {
    p_user: userId, p_kind: kind, p_user_limit: mine[kind], p_total_limit: all[kind] ?? limit("DAILY_TOTAL_LIMIT", 300),
  }));
  if (!id) throw new Problem("You've reached today's limit. Please try again tomorrow.", 429);
  return id as number;
}

/** Holds a place for one model picture. Each person's limit comes from the plans and user_limits tables. */
export async function claimLook(admin: SupabaseClient, userId: string): Promise<number> {
  const r = ok(await admin.rpc("claim_look", { p_user: userId, p_total_limit: limit("DAILY_TOTAL_LOOK_LIMIT", 50) }));
  if (r.id) return r.id;
  if (r.refused === "limit") throw new Problem("You've reached your daily image-generation limit.", 429, { code: "look_limit", quota: r.quota });
  if (r.refused === "failing") throw new Problem("Too many pictures haven't worked today. Please try again tomorrow.", 429);
  throw new Problem("We've made all the pictures we can for today. Please try again tomorrow.", 429);
}
export const endLook = async (admin: SupabaseClient, id: number, status: "done" | "failed") => ok(await admin.from("ai_usage").update({ status }).eq("id", id));

type Content = { type: "input_text"; text: string } | { type: "input_image"; image_url: string; detail: "original" };

/** Sends one request to OpenAI. Messages shown to users never name the provider; the logs do. */
// deno-lint-ignore no-explicit-any
export async function callOpenAI(path: string, body: unknown, timeout: number): Promise<any> {
  // Pictures can be paid for by a different OpenAI account from everything else.
  const key = (path.startsWith("images/") && Deno.env.get("OPENAI_IMAGE_API_KEY")) || Deno.env.get("OPENAI_API_KEY");
  if (!key) throw new Problem("Our styling system isn't set up yet.", 503);
  let res: Response;
  // deno-lint-ignore no-explicit-any
  let data: any;
  try {
    res = await fetch(`https://api.openai.com/v1/${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(timeout),
      body: JSON.stringify(body),
    });
    data = await res.json();
  } catch (e) {
    console.error("OpenAI unreachable", e);
    throw new Problem("Our system took too long to answer. Please try again.", 504);
  }
  if (!res.ok) {
    const code = data?.error?.code;
    console.error("OpenAI error", res.status, code, data?.error?.message);
    if (code === "moderation_blocked") throw new Problem("We can't make a picture of this outfit. Please try a different one.", 422);
    if ([401, 403].includes(res.status) || code === "model_not_found") throw new Problem("This feature isn't switched on yet. Please try again later.", 503);
    if (code === "insufficient_quota") throw new Problem("Our styling system is paused for now. Please try again later.", 503);
    if (res.status === 429) throw new Problem("We're a little busy. Please try again in a minute.", 503);
    throw new Problem("Our system couldn't process this. Please try again.", 502);
  }
  return data;
}

/** Adds what a job used to its row in ai_usage. */
export async function record(admin: SupabaseClient, usageId: number, used?: { input_tokens: number; output_tokens: number }) {
  if (!used) return;
  const { data: row } = await admin.from("ai_usage").select("input_tokens, output_tokens").eq("id", usageId).single();
  await admin.from("ai_usage").update({
    input_tokens: (row?.input_tokens ?? 0) + used.input_tokens,
    output_tokens: (row?.output_tokens ?? 0) + used.output_tokens,
  }).eq("id", usageId);
}

/** One OpenAI request whose answer must match the given JSON schema. */
export async function askOpenAI<T>(admin: SupabaseClient, usageId: number, o: {
  name: string; schema: unknown; instructions: string; content: Content[];
}): Promise<T> {
  const data = await callOpenAI("responses", {
    model: Deno.env.get("OPENAI_MODEL") ?? "gpt-6.1-terra",
    store: false,
    reasoning: { effort: "low" },
    max_output_tokens: 12000,
    instructions: o.instructions,
    input: [{ role: "user", content: o.content }],
    text: { format: { type: "json_schema", name: o.name, strict: true, schema: o.schema } },
  }, 100_000);
  await record(admin, usageId, data?.usage);
  // deno-lint-ignore no-explicit-any
  const parts = (data?.output ?? []).filter((x: any) => x.type === "message").flatMap((x: any) => x.content);
  // deno-lint-ignore no-explicit-any
  if (parts.some((p: any) => p.type === "refusal")) throw new Problem("We can't read this one. Please try a different photo or request.", 422);
  // deno-lint-ignore no-explicit-any
  const text = parts.filter((p: any) => p.type === "output_text").map((p: any) => p.text).join("");
  if (data?.status !== "completed" || !text) throw new Problem("The answer was cut short. Please try again.", 502);
  return JSON.parse(text) as T;
}

/** Shorthand for strict schemas, where every field is required. */
export const obj = (properties: Record<string, unknown>) => ({
  type: "object", properties, required: Object.keys(properties), additionalProperties: false,
});
export const list = (items: unknown) => ({ type: "array", items });
export const str = { type: "string" };
export const maybe = (type: string) => ({ type: [type, "null"] });

export const uuid = /^[0-9a-f-]{36}$/i;
export const cut = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
export const CATEGORIES = ["Shirts and Tops", "Bottoms", "Jackets", "Shoes", "Accessories", "Ethnic Wear", "Other"];

/** What someone's past feedback says about their taste, newest first, as short lines a stylist can follow.
    Only lasting preferences count. "Swap this shirt for a black one" was about one outfit, so it never spreads to others. */
export async function lessons(admin: SupabaseClient, userId: string, most = 20): Promise<string[]> {
  const rows = ok(await admin.from("outfit_feedback").select("kind, reasons, note, learned").eq("user_id", userId)
    .order("created_at", { ascending: false }).limit(40)) ?? [];
  const all = rows.flatMap((r) => r.learned.length ? r.learned as string[] : r.kind === "skip" ? [[...r.reasons, r.note].filter(Boolean).join("; ")] : r.reasons as string[]);
  return [...new Set(all.map((x) => x.replace(/\s+/g, " ").trim().slice(0, 300)).filter(Boolean))].slice(0, most);
}
