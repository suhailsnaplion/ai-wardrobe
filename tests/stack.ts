// A small local stand-in for Supabase and OpenAI, so the real app, SQL and functions can be tested free of charge.
// The database is genuine Postgres (PGlite), so the access rules are really enforced.
import { PGlite } from "npm:@electric-sql/pglite@0.3";

const root = new URL("../", import.meta.url);
const json = (d: unknown, status = 200, h: Record<string, string> = {}) => new Response(d === undefined ? null : JSON.stringify(d), {
  status, headers: { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", ...h },
});
const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const ident = (s: string) => { if (!/^[a-z_]+$/.test(s)) throw new Error("bad name " + s); return `"${s}"`; };
export type Fake = { requests: any[]; keys: string[]; mail: any[]; answer: (body: any) => unknown; web: (url: string) => Response | null; checks: any[]; check: (body: any) => any };

export async function startStack(port: number) {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    grant usage on schema auth, storage, public to anon, authenticated, service_role;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, password text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, unique (bucket_id, name));
    create function storage.foldername(n text) returns text[] language sql immutable as $$ select (string_to_array(n, '/'))[1:array_length(string_to_array(n, '/'), 1) - 1] $$;
    alter table storage.objects enable row level security;
    grant all on storage.objects to anon, authenticated, service_role;
    -- Supabase projects have granted this by default; the migration has to cope with it.
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`);
  const steps = [...Deno.readDirSync(new URL("supabase/migrations", root))].map((f) => f.name).sort();
  for (const f of steps) await db.exec(await Deno.readTextFile(new URL("supabase/migrations/" + f, root)));

  const files = new Map<string, Uint8Array>();
  const types = Object.fromEntries((await db.query<any>(`select table_name || '.' || column_name k, case when data_type = 'ARRAY' then udt_name when data_type = 'jsonb' then 'jsonb' else '' end t from information_schema.columns where table_schema = 'public'`)).rows.map((r) => [r.k, r.t]));

  type Who = { role: string; uid: string };
  const who = (req: Request): Who => {
    const t = (req.headers.get("authorization") ?? "").replace("Bearer ", "") || req.headers.get("apikey") || "";
    if (t === "service") return { role: "service_role", uid: "" };
    try { return { role: "authenticated", uid: JSON.parse(atob(t.split(".")[1])).sub }; } catch { return { role: "anon", uid: "" }; }
  };
  const as = <T = any>(w: Who, sql: string, args: unknown[] = []) => db.transaction(async (tx) => {
    await tx.query("select set_config('request.uid', $1, true)", [w.uid]);
    await tx.exec(`set local role ${w.role}`);
    return (await tx.query<T>(sql, args)).rows;
  });

  async function rest(req: Request, url: URL) {
    const w = who(req), name = url.pathname.slice("/rest/v1/".length);
    const body = req.method === "GET" || req.method === "DELETE" ? null : await req.json();
    if (name.startsWith("rpc/")) {
      const keys = Object.keys(body);
      return json((await as(w, `select public.${ident(name.slice(4))}(${keys.map((k, i) => `${ident(k)} => $${i + 1}`).join(",")}) r`, keys.map((k) => body[k])))[0].r);
    }
    const args: unknown[] = [], arg = (v: unknown) => `$${args.push(v)}`;
    const one = (col: string, expr: string): string => {
      const dot = expr.indexOf("."), op = expr.slice(0, dot), v = expr.slice(dot + 1), c = ident(col);
      if (op === "is") return `${c} is ${v === "null" ? "null" : v === "true"}`;
      if (op === "in") return `${c}::text = any(${arg(v.slice(1, -1).split(",").map((x) => x.replace(/^"|"$/g, "")))}::text[])`;
      const sign = ({ eq: "=", neq: "<>", gte: ">=", lt: "<", gt: ">" } as any)[op];
      if (!sign) throw new Error("operator " + op);
      if (v === "true" || v === "false") return `${c} ${sign} ${v}`;
      return `${c} ${sign} ${arg(v)}`;
    };
    // or=(a.op.v,and(b.op.v,c.op.v))
    const group = (s: string, glue: string): string => {
      const parts: string[] = []; let depth = 0, cur = "";
      for (const ch of s) { if (ch === "," && !depth) { parts.push(cur); cur = ""; } else { depth += ch === "(" ? 1 : ch === ")" ? -1 : 0; cur += ch; } }
      return "(" + [...parts, cur].map((p) => p.startsWith("and(") ? group(p.slice(4, -1), " and ") : one(p.slice(0, p.indexOf(".")), p.slice(p.indexOf(".") + 1))).join(glue) + ")";
    };
    const filters = () => [...url.searchParams].filter(([k]) => !["select", "order", "limit", "on_conflict", "columns", "offset"].includes(k))
      .map(([k, v]) => k === "or" ? group(v.slice(1, -1), " or ") : one(k, v)).join(" and ") || "true";
    const t = `public.${ident(name)}`, cols = (url.searchParams.get("select") ?? "*").split(",").map((c) => c === "*" ? c : ident(c)).join(",");
    const val = (k: string, v: any) => { const ty = types[`${name}.${k}`]; return ty === "jsonb" ? `${arg(v === null ? null : JSON.stringify(v))}::jsonb` : ty ? `${arg(v)}::${ident(ty)}` : arg(v); };
    let rows: any[];
    if (req.method === "GET") {
      const order = url.searchParams.get("order"), lim = Number(url.searchParams.get("limit"));
      const f = filters();
      rows = await as(w, `select ${cols} from ${t} where ${f} ${order ? `order by ${order.split(",").map((o) => `${ident(o.split(".")[0])} ${o.includes(".desc") ? "desc" : "asc"}`)}` : ""} ${lim ? `limit ${lim}` : ""}`, args);
    } else if (req.method === "POST") {
      rows = [];
      for (const r of Array.isArray(body) ? body : [body]) {
        args.length = 0;
        const keys = Object.keys(r), values = keys.map((k) => val(k, r[k])), merge = req.headers.get("prefer")?.includes("merge-duplicates"), con = url.searchParams.get("on_conflict") ?? (merge ? { cutouts: "item_id", gap_reports: "user_id" }[name] : null);
        rows.push(...await as(w, `insert into ${t} (${keys.map(ident)}) values (${values}) ${con ? `on conflict (${con.split(",").map(ident)}) do update set ${keys.map((k) => `${ident(k)} = excluded.${ident(k)}`)}` : ""} returning ${cols}`, args));
      }
    } else if (req.method === "PATCH") {
      const set = Object.keys(body).map((k) => `${ident(k)} = ${val(k, body[k])}`).join(",");
      rows = await as(w, `update ${t} set ${set} where ${filters()} returning ${cols}`, args);
    } else rows = await as(w, `delete from ${t} where ${filters()} returning ${cols}`, args);
    // Dates go out as plain days, like PostgREST does.
    for (const r of rows) for (const k of ["for_date", "worn_on"]) if (r[k] instanceof Date) r[k] = r[k].toISOString().slice(0, 10);
    if (req.headers.get("accept")?.includes("vnd.pgrst.object")) {
      if (rows.length !== 1) return json({ code: "PGRST116", message: "Cannot coerce the result to a single JSON object", details: `The result contains ${rows.length} rows` }, 406);
      return json(rows[0]);
    }
    return json(rows);
  }

  async function auth(req: Request, url: URL) {
    const path = url.pathname.slice("/auth/v1/".length), body = ["POST", "PUT"].includes(req.method) ? await req.json().catch(() => ({})) : {};
    const user = (r: any) => ({ id: r.id, aud: "authenticated", role: "authenticated", email: r.email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" });
    const session = (r: any) => { const exp = Math.floor(Date.now() / 1000) + 3600; return { access_token: `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: r.id, exp, role: "authenticated" })}.x`, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: r.id, user: user(r) }; };
    if (path === "signup") {
      try { return json(session((await db.query("insert into auth.users (email, password) values ($1, $2) returning *", [body.email, body.password])).rows[0])); }
      catch { return json({ code: 422, error_code: "user_already_exists", msg: "User already registered" }, 422); }
    }
    if (path === "recover") {
      // Stands in for the email: prints the link that would have been sent.
      console.log(`Reset link for ${body.email}: ${url.searchParams.get("redirect_to")}?code=${b64(body.email)}`);
      return json({});
    }
    if (path === "token" && url.searchParams.get("grant_type") === "pkce") {
      return json(session((await db.query("select * from auth.users where email = $1", [JSON.parse(atob(body.auth_code))])).rows[0]));
    }
    if (path === "user" && req.method === "PUT") {
      const r = (await db.query("update auth.users set password = coalesce($2, password) where id = $1 returning *", [who(req).uid, body.password ?? null])).rows[0];
      return json(user(r));
    }
    if (path === "token") {
      const r = url.searchParams.get("grant_type") === "refresh_token"
        ? (await db.query("select * from auth.users where id = $1", [body.refresh_token])).rows[0]
        : (await db.query("select * from auth.users where email = $1 and password = $2", [body.email, body.password])).rows[0];
      return r ? json(session(r)) : json({ code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" }, 400);
    }
    if (path === "user") {
      const r = (await db.query("select * from auth.users where id = $1", [who(req).uid || null])).rows[0];
      return r ? json(user(r)) : json({ code: 401, msg: "invalid JWT" }, 401);
    }
    if (path === "logout") return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*" } });
    if (path.startsWith("admin/users/") && req.method === "GET" && who(req).role === "service_role") {
      const r = (await db.query("select * from auth.users where id = $1", [path.slice(12)])).rows[0];
      return r ? json(user(r)) : json({ msg: "User not found" }, 404);
    }
    if (path.startsWith("admin/users/") && req.method === "DELETE" && who(req).role === "service_role") {
      await db.query("delete from auth.users where id = $1", [path.slice(12)]);
      return json({});
    }
    return json({ msg: "not found" }, 404);
  }

  async function storage(req: Request, url: URL) {
    const path = decodeURIComponent(url.pathname.slice("/storage/v1/object/".length)), w = who(req);
    const [, op, bucket, name] = path.match(/^(sign\/|list\/)?(wardrobe|garments)(?:\/(.+))?$/) ?? [];
    if (!bucket) return json({ message: "Bucket not found" }, 404);
    const key = (n: string) => bucket === "wardrobe" ? n : `${n}@${bucket}`;
    if (op === "sign/" && req.method === "GET") {
      const f = files.get(key(name));
      return f && url.searchParams.get("token") === "t" ? new Response(f as BodyInit, { headers: { "content-type": "image/jpeg", "access-control-allow-origin": "*" } }) : json({ message: "no" }, 400);
    }
    if (op === "sign/") {
      const { paths } = await req.json(), seen = (await as(w, "select name from storage.objects where bucket_id = $1 and name = any($2)", [bucket, paths])).map((r) => r.name);
      return json(paths.map((p: string) => seen.includes(p) ? { path: p, signedURL: `/object/sign/${bucket}/${p}?token=t`, error: null } : { path: p, signedURL: null, error: "Not found" }));
    }
    if (op === "list/") {
      const { prefix, limit } = await req.json();
      return json((await as(w, "select id, name from storage.objects where bucket_id = $1 and name like $2 limit $3", [bucket, prefix + "/%", limit])).map((r) => ({ ...r, name: r.name.split("/").pop() })));
    }
    if (!name && req.method === "DELETE") {
      const { prefixes } = await req.json(), gone = await as(w, "delete from storage.objects where bucket_id = $1 and name = any($2) returning name", [bucket, prefixes]);
      gone.forEach((g) => files.delete(key(g.name)));
      return json(gone);
    }
    if (req.method === "POST") {
      // The library sends the file as a form part with an empty name, which Deno's form reader drops, so cut it out by hand.
      let body = new Uint8Array(await req.arrayBuffer());
      const edge = (req.headers.get("content-type") ?? "").match(/boundary=(.+)$/)?.[1];
      if (edge) {
        const raw = Array.from(body, (c) => String.fromCharCode(c)).join(""), at = raw.search(/name="";? ?filename=/);
        body = body.slice(raw.indexOf("\r\n\r\n", at) + 4, raw.indexOf("\r\n--" + edge, at));
      }
      await as(w, "insert into storage.objects (bucket_id, name) values ($1, $2)" + (req.headers.get("x-upsert") === "true" ? " on conflict (bucket_id, name) do update set name = excluded.name" : ""), [bucket, name]);
      files.set(key(name), body);
      return json({ Key: path, Id: "x" });
    }
    const ok = (await as(w, "select 1 from storage.objects where bucket_id = $1 and name = $2", [bucket, name])).length;
    return ok ? new Response(files.get(key(name)) as BodyInit, { headers: { "content-type": "image/jpeg" } }) : json({ message: "Object not found" }, 400);
  }

  // Load the real functions, catching the handlers they hand to Deno.serve.
  Deno.env.set("SUPABASE_URL", `http://127.0.0.1:${port}`);
  Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"service"}');
  Deno.env.set("OPENAI_API_KEY", "test");
  const realServe = Deno.serve, functions: Record<string, (r: Request) => Promise<Response>> = {};
  for (const f of ["analyze-photo", "suggest", "try-on", "delete-account", "stylist", "check-product", "shop", "account"]) {
    (Deno as any).serve = (h: any) => { functions[f] = h; };
    await import(new URL(`supabase/functions/${f}/index.ts?${port}`, root).href);
  }
  (Deno as any).serve = realServe;

  const ai: Fake = { requests: [], keys: [], mail: [], answer: () => ({}), web: () => null, checks: [],
    // Checking a picture against the clothes, and reading a note about how to wear them. All is well unless a test says otherwise.
    check: (b) => b.text.format.name === "wearing_note" ? { how: JSON.parse(b.input[0].content[0].text.split("Note: ")[1]), changes_clothes: false }
      : { items: b.input[0].content[0].text.split("\n").map((_: string, n: number) => ({ number: n + 1, visible: true, seen: "the item", same_colour: "yes", same_kind: "yes" })), added: [] } };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input: any, init?: any) => {
    const to = String(input?.url ?? input);
    if (/^https:\/\/(serpapi\.com|[^/]*(myntra|amazon|amzn|a\.co|snitch|shopify|myntassets|gstatic))/.test(to)) return ai.web(to) ?? new Response("blocked", { status: 403 });
    if (to === "https://api.resend.com/emails") { ai.mail.push(JSON.parse(init.body)); return Response.json({ id: "x" }); }
    if (!to.startsWith("https://api.openai.com/")) return realFetch(input, init);
    const body = JSON.parse(init.body);
    if (["look_check", "wearing_note"].includes(body.text?.format?.name)) {
      ai.checks.push(body);
      return Response.json({ status: "completed", usage: { input_tokens: 0, output_tokens: 0 }, output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(ai.check(body)) }] }] });
    }
    ai.requests.push(body);
    ai.keys.push(init.headers.Authorization);
    const a = await ai.answer(body);
    if (a instanceof Response) return a;
    if (to.endsWith("/images/edits")) return Response.json({ usage: { input_tokens: 2000, output_tokens: 1600 }, data: [{ b64_json: a }] });
    return Response.json({ status: "completed", usage: { input_tokens: 3000, output_tokens: 900 }, output: [{ type: "reasoning" }, { type: "message", content: [{ type: "output_text", text: JSON.stringify(a) }] }] });
  };

  const server = realServe({ port, hostname: "127.0.0.1", onListen() {} }, async (req) => {
    const url = new URL(req.url), p = url.pathname;
    if (req.method === "OPTIONS") return json({});
    try {
      if (p.startsWith("/rest/v1/")) return await rest(req, url);
      if (p.startsWith("/auth/v1/")) return await auth(req, url);
      if (p.startsWith("/storage/v1/object/")) return await storage(req, url);
      if (p.startsWith("/functions/v1/")) return await functions[p.slice(14)](req);
    } catch (e: any) {
      if (!e.code) console.error(p, e.message);
      return json({ code: e.code, message: e.message }, e.code === "42501" ? 403 : 400);
    }
    if (p === "/js/config.js") return new Response(`export const SUPABASE_URL="http://127.0.0.1:${port}";export const SUPABASE_PUBLISHABLE_KEY="public";export const SITE_URL="https://getmodo.vercel.app/";`, { headers: { "content-type": "text/javascript" } });
    try {
      const file = p === "/" ? "/index.html" : p;
      let data: BodyInit = await Deno.readFile(new URL("docs" + file, root)) as BodyInit;
      if (file === "/index.html") data = new TextDecoder().decode(data as any).replaceAll("https://*.supabase.co", `https://*.supabase.co http://127.0.0.1:${port}`);
      return new Response(data, { headers: { "cache-control": "no-store", "content-type": ({ html: "text/html", js: "text/javascript", mjs: "text/javascript", wasm: "application/wasm", css: "text/css", avif: "image/avif" } as any)[file.split(".").pop()!] ?? "application/octet-stream" } });
    } catch { return new Response("not found", { status: 404 }); }
  });
  return { db, ai, files, functions, stop: async () => { globalThis.fetch = realFetch; await server.shutdown(); await db.close(); } };
}

// ---------- made-up answers ----------
const px = (x1: number, y1: number, x2: number, y2: number) => ({ x1, y1, x2, y2 });
export const found = (over: Record<string, unknown> = {}) => ({
  person_number: null, box: px(110, 100, 290, 320), category: "Shirts and Tops", title: "Navy cotton shirt", description: "A plain navy shirt with a button front.",
  type: "Shirt", colour: "Navy", pattern: "Plain", fabric: "Cotton", season: ["Winter"], occasion: ["Casual"], tags: ["button-front", "Long sleeve", "smart"],
  partly_hidden: false, hidden_note: null, unsure_fields: [], unsure_note: null, same_as_number: null, same_as_reason: null, ...over,
});
export const look = (x = 0, over: Record<string, unknown> = {}) => [
  found({ box: px(x + 110, 100, x + 290, 320), ...over }),
  found({ box: px(x + 125, 325, x + 275, 560), category: "Bottoms", title: "Khaki chinos", type: "Chinos", colour: "Khaki", ...over }),
  found({ box: px(x + 115, 570, x + 285, 610), category: "Shoes", title: "Black loafers", type: "Loafers", colour: "Black", ...over }),
];
export const person = (n: number) => ({ number: n, description: `person ${n}`, box: px(400 * n - 300, 10, 400 * n - 100, 620) });
export const outfits = (...sets: (number[] | [number[], number])[]) => ({
  outfits: sets.map((s, i) => ({ title: `Look ${i + 1}`, reason: "They work together.", occasion: "Casual", item_numbers: Array.isArray(s[0]) ? s[0] : s, day: Array.isArray(s[0]) ? s[1] : null })),
  note: null,
});
