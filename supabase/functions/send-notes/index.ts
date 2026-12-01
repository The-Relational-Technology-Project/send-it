// Works through the outbox: the notes SEND IT! owes neighbors.
//   sent: a project reached its number. Everyone who is in (and gave an email) hears it is going,
//         and sees what else is building. Whoever floated it gets the list of who is in.
//   approved: a steward put a project up. The floater hears, with their private link to who is in.
//   contact: a message from the contact page, mailed to the steward (CONTACT_TO).
// Sends through Resend. Until RESEND_API_KEY and NOTES_FROM are set as secrets, it does nothing
// and leaves the outbox alone. A note more than three days late is dropped, not sent stale.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const FROM = Deno.env.get("NOTES_FROM") ?? ""; // e.g. SEND IT! <hello@yourdomain>
const SITE = (Deno.env.get("SITE_URL") ?? "https://justsendit.here").replace(/\/$/, "");

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ENTITIES[c]);
const bare = (url: string) => url.replace("https://", "");
const wrap = (body: string) =>
  `<div style="font-family:Georgia,serif;font-size:17px;line-height:1.5;color:#1b2b3c;max-width:520px">${body}` +
  `<p style="font-size:14px;color:#55647a;margin-top:28px">SEND IT! The Sunset neighborhood kickstarter. <a href="${SITE}" style="color:#55647a">${bare(SITE)}</a></p></div>`;

// How a floater should treat the names and contacts of the neighbors who backed them.
const care =
  `<p style="margin-top:22px"><b>That list is a trust.</b></p><ul style="padding-left:20px">` +
  `<li>These neighbors said yes to this project. Use the list to make it happen, and for nothing else.</li>` +
  `<li>Don't add anyone to a newsletter or another list.</li>` +
  `<li>Writing to everyone at once? Use BCC, so neighbors don't see each other's addresses.</li>` +
  `<li>Don't pass it on. When the project is done, delete your copy.</li></ul>`;

async function send(to: string, subject: string, html: string, replyTo?: string): Promise<boolean> {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [to], subject, html, ...(replyTo ? { reply_to: replyTo } : {}) }),
  });
  if (!r.ok) console.error("resend", r.status, await r.text());
  return r.ok;
}

async function sentNote(projectId: string): Promise<string> {
  const { data: p } = await db.from("projects").select("*").eq("id", projectId).single();
  if (!p) return "project gone";
  const { data: backers } = await db.from("backings").select("name,reach,email,pledge,ways,note").eq("project_id", projectId).eq("waitlisted", false).order("created_at");
  const today = new Date().toISOString().slice(0, 10);
  const { data: open } = await db.from("projects").select("id,slug,title,goal,unit,until")
    .eq("status", "open").neq("id", projectId).is("sent_at", null).gte("until", today).order("goal").limit(3);
  const all = backers ?? [];
  const link = `${SITE}/${p.slug}`;
  const others = (open ?? []).length
    ? `<p style="margin-top:24px"><b>Also building in the Sunset</b></p><ul style="padding-left:20px">` +
      (open ?? []).map((o) => `<li><a href="${SITE}/${esc(o.slug)}" style="color:#b7360f">${esc(o.title)}</a>: needs ${o.goal} ${esc(o.unit)}</li>`).join("") + `</ul>`
    : "";
  let ok = 0, tried = 0;
  for (const b of all.filter((x) => x.email)) {
    tried++;
    const html = wrap(
      `<p>${esc(b.name)}, it's going.</p>` +
      `<p><b>${esc(p.title)}</b> reached its number: ${all.length} of ${p.goal} ${esc(p.unit)}. ${esc(p.by_name)} will be in touch with the details.</p>` +
      `<p><a href="${link}" style="color:#b7360f">${bare(link)}</a></p>${others}` +
      `<p style="font-size:14px;color:#55647a">You're getting this because you counted yourself in.</p>`);
    if (await send(b.email, `It's going: ${p.title}`, html)) ok++;
  }
  if (p.email) {
    tried++;
    const rows = all.map((b) =>
      `<li><b>${esc(b.name)}</b>, ${esc(b.reach)}${b.pledge ? `, $${b.pledge} pledged` : ""}` +
      `${(b.ways ?? []).length ? `, ${esc(b.ways.join(", "))}` : ""}${b.note ? `<br><i>${esc(b.note)}</i>` : ""}</li>`).join("");
    const html = wrap(
      `<p>${esc(p.by_name)}, it's going.</p>` +
      `<p><b>${esc(p.title)}</b> has ${all.length} of ${p.goal} ${esc(p.unit)}. Here is everyone who is in. They are expecting to hear from you.</p>` +
      `<ul style="padding-left:20px">${rows}</ul>${care}` +
      `<p>The list stays up to date on your private page, where you can also download it: <a href="${SITE}/mine/${p.manage_token}" style="color:#b7360f">${bare(SITE)}/mine/…</a></p>`);
    if (await send(p.email, `SEND IT! ${p.title} reached its number`, html)) ok++;
  }
  return `${ok} of ${tried} sent`;
}

async function approvedNote(projectId: string): Promise<string> {
  const { data: p } = await db.from("projects").select("*").eq("id", projectId).single();
  if (!p) return "project gone";
  if (!p.email) return "floater gave no email";
  const link = `${SITE}/${p.slug}`;
  const html = wrap(
    `<p>${esc(p.by_name)}, it's up.</p>` +
    `<p><b>${esc(p.title)}</b> is on the board. This is the link to pass around:</p>` +
    `<p><a href="${link}" style="color:#b7360f;font-size:20px">${bare(link)}</a></p>` +
    `<p>And this one is only for you. It shows who is in and how to reach them, and lets you download the list:</p>` +
    `<p><a href="${SITE}/mine/${p.manage_token}" style="color:#b7360f">Your private page</a></p>${care}`);
  return (await send(p.email, `It's up: ${p.title}`, html)) ? "sent" : "failed";
}

async function contactNote(m: Record<string, string>): Promise<string> {
  const to = Deno.env.get("CONTACT_TO") ?? "";
  if (!to) return "no CONTACT_TO set";
  const isEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m.reach ?? "");
  const html = wrap(`<p><b>${esc(m.name)}</b> (${esc(m.reach)}) wrote from the contact page:</p><p style="white-space:pre-wrap">${esc(m.message)}</p>`);
  return (await send(to, `SEND IT! message from ${m.name}`, html, isEmail ? m.reach : undefined)) ? "sent" : "failed";
}

Deno.serve(async () => {
  if (!KEY || !FROM) return Response.json({ configured: false });
  const now = () => new Date().toISOString();
  const cutoff = new Date(Date.now() - 3 * 864e5).toISOString();
  await db.from("outbox").update({ done_at: now(), result: "too late to send" }).is("done_at", null).eq("kind", "sent").lt("created_at", cutoff);
  const { data: due } = await db.from("outbox").select("*").is("done_at", null).order("id").limit(10);
  const out: string[] = [];
  for (const row of due ?? []) {
    // Claim it first, so two runs never send the same note twice.
    const { data: mine } = await db.from("outbox").update({ done_at: now(), result: "sending" }).eq("id", row.id).is("done_at", null).select();
    if (!mine?.length) continue;
    const result = row.kind === "sent" ? await sentNote(row.project_id) : row.kind === "approved" ? await approvedNote(row.project_id) : row.kind === "contact" ? await contactNote(row.payload ?? {}) : "unknown kind";
    await db.from("outbox").update({ result }).eq("id", row.id);
    out.push(`${row.kind} ${row.project_id}: ${result}`);
  }
  return Response.json({ configured: true, done: out });
});
