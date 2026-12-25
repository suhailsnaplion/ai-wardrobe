// Someone's picture allowance, the plans on offer, and asking the owner for an upgrade.
// Nothing is charged and nobody is upgraded automatically: the owner does that by hand in Supabase.
import { type Ctx, cut, ok, Problem, serve } from "../_shared/common.ts";
import { amazonTag } from "../_shared/shops.ts";

type Plan = { id: string; name: string; look_limit: number; price_text: string; about: string; position: number };
type Quota = { plan: string; plan_name: string; limit: number; used: number; next_at: string | null };

async function status({ admin, userId }: Ctx) {
  const [quota, plans, open] = await Promise.all([
    admin.rpc("look_quota", { p_user: userId }).then(ok) as Promise<Quota>,
    admin.from("plans").select("id, name, look_limit, price_text, about, position").eq("active", true).order("position").then(ok) as Promise<Plan[]>,
    admin.from("upgrade_requests").select("created_at, requested_plan").eq("user_id", userId).eq("status", "new").maybeSingle().then(ok),
  ]);
  const at = plans.find((p) => p.id === quota.plan)?.position ?? 0;
  const show = ({ id, name, price_text, about }: Plan) => ({ id, name, price: price_text, about });
  return {
    amazon_tag: amazonTag(), quota, asked: open,
    plan: show(plans.find((p) => p.id === quota.plan) ?? { id: quota.plan, name: quota.plan_name, price_text: "", about: "" } as Plan),
    upgrades: plans.filter((p) => p.position > at).map(show),
  };
}

/** Tells the owner by email. The request is already saved, so a problem here never loses it. */
async function notify(r: Record<string, unknown>, plan: Plan): Promise<boolean> {
  const to = Deno.env.get("ADMIN_EMAIL"), key = Deno.env.get("RESEND_API_KEY");
  if (!to || !key) { console.error("Upgrade request saved, but ADMIN_EMAIL or RESEND_API_KEY isn't set, so no email was sent."); return false; }
  const when = new Date(String(r.created_at)).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST", signal: AbortSignal.timeout(8_000),
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `upgrade-${r.id}` },
      body: JSON.stringify({
        from: Deno.env.get("EMAIL_FROM") ?? "Modo <onboarding@resend.dev>", to: [to], reply_to: r.email,
        subject: `Modo upgrade request from ${cut(r.name || r.email, 60)}`,
        text: [
          "Someone has asked to upgrade their Modo account.", "",
          `Name: ${r.name || "Not given"}`, `Email: ${r.email}`,
          `Current plan: ${r.current_plan}`, `Current limit: ${r.current_limit} pictures in 24 hours (${r.used} used)`,
          `Asked for: ${plan.name}${plan.price_text ? `, ${plan.price_text}` : ""} (${plan.look_limit} pictures in 24 hours)`,
          `Asked at: ${when} (India time)`, "",
          "Reply to this email to answer them directly.",
          `To upgrade them, open the user_limits table in Supabase, find ${r.user_id} and change plan_id to "${plan.id}".`,
        ].join("\n"),
      }),
    });
    if (!res.ok) console.error("Upgrade email", res.status, (await res.text()).slice(0, 300));
    else await res.body?.cancel();
    return res.ok;
  } catch (e) { console.error("Upgrade email", (e as Error).name); return false; }
}

async function upgrade(ctx: Ctx) {
  const { admin, userId, email, body } = ctx, now = await status(ctx);
  const pick = now.upgrades.find((p) => p.id === body.plan) ?? (body.plan ? null : now.upgrades[0]);
  if (!pick) throw new Problem("That plan isn't available right now.");
  if (!email) throw new Problem("Your account has no email address we can reply to.");
  const plan = ok(await admin.from("plans").select("*").eq("id", pick.id).single()) as Plan;
  const open = () => admin.from("upgrade_requests").select("*").eq("user_id", userId).eq("status", "new").maybeSingle().then(ok);
  let row = await open();
  if (!row) {
    const name = cut(ok(await admin.from("profiles").select("name").eq("id", userId).single())?.name, 60);
    const made = await admin.from("upgrade_requests").insert({
      user_id: userId, name, email, current_plan: now.quota.plan, current_limit: now.quota.limit, used: now.quota.used, requested_plan: plan.id,
    }).select().single();
    if (made.error && made.error.code !== "23505") throw made.error;        // 23505: a double tap, already saved
    row = made.data ?? await open();
    // Gives the owner a ready row to edit. Someone's own limit is never touched.
    ok(await admin.from("user_limits").upsert({ user_id: userId }, { onConflict: "user_id", ignoreDuplicates: true }));
  }
  if (row && !row.emailed_at) {
    const asked = row.requested_plan === plan.id ? plan : ok(await admin.from("plans").select("*").eq("id", row.requested_plan).single()) as Plan;
    if (await notify(row, asked)) ok(await admin.from("upgrade_requests").update({ emailed_at: new Date().toISOString() }).eq("id", row.id));
  }
  return { asked: { created_at: row!.created_at, requested_plan: row!.requested_plan } };
}

serve((ctx) => {
  if (ctx.body.task === "status") return status(ctx);
  if (ctx.body.task === "upgrade") return upgrade(ctx);
  throw new Problem("Nothing to do.");
});
