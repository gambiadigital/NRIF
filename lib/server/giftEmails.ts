import "server-only";
import { q, one, settings } from "./db";
import { shortLink, siteUrl } from "./messages";
import { giftEmailHtml, SHARE_ASK } from "./emailHtml";
import { BACK_MY_RUN_FROM, ensureFundraisers, SHARE_GOAL, type GiftRow } from "./fundraising";
import { RUN } from "@/lib/data";
import { money } from "@/lib/format";

/*
 * The emails Back my run sends, queued in the outbox with their designed HTML (messages.html), so they go out with the
 * rest and show in Admin → Messages:
 *   gift-thanks  to the giver (if they gave an email): a receipt and a thank-you, with the runner's page to share on.
 *   gift-runner  to the runner's booking email: who backed them and their message (never the amount, which stays
 *                between the giver and NRIF), and a nudge to keep sharing.
 *   share-nudge  once per booking, from the daily job: a paid booking whose runners have not reached 10 people two
 *                days after paying hears how far each page has got.
 */

export type GiftRunner = { bookingId: string; email: string; fullName: string; slug: string; publicName: string; event: string };

async function contact() {
  const s = await settings(["contact_email", "contact_phone", "contact_whatsapp"]);
  return { email: s.contact_email?.trim() || undefined, phone: s.contact_phone?.trim() || undefined, whatsapp: s.contact_whatsapp?.trim() || undefined };
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/**
 * The runner's booking: the link that opens it (where their share buttons and progress are), and whether the runner is
 * the person who booked (a parent who booked for a child reads "Awa's run", not "your run").
 */
async function bookingOf(bookingId: string, fullName: string) {
  const b = await one<{ reference: string; access_key: string; lead: string | null }>(
    "select b.reference, b.access_key, (select p.full_name from participants p where p.booking_id = b.id order by p.position limit 1) as lead from bookings b where b.id = $1",
    [bookingId],
  );
  return b ? { link: shortLink(b.reference, b.access_key), own: !b.lead || b.lead === fullName } : { link: siteUrl(), own: true };
}

export async function queueGiftEmails(d: GiftRow, runner: GiftRunner | null) {
  const site = siteUrl();
  const c = await contact();
  const amount = money(Number(d.amount), "GMD");
  // The giver's own receipt uses their name even if they gave anonymously; the runner only sees it if they did not.
  const giver = d.donor_name?.trim() || null;
  const shown = d.anonymous ? null : giver;
  const page = runner ? `${site}/give/${runner.slug}` : null;

  if (d.donor_email) {
    const first = giver ? firstName(giver) : "friend";
    const quoted = d.quoted_amount && d.quoted_currency ? ` (${money(Number(d.quoted_amount), d.quoted_currency as never, { decimals: true })} by card)` : "";
    const text = runner
      ? `Thank you, ${first}. Your gift of ${amount}${quoted} to NRIF's Endowment Fund, through ${runner.publicName}'s run, has arrived.\n\n` +
        `${runner.publicName} runs the ${runner.event} on ${RUN.dateLong} for research and innovation in The Gambia, and you are now part of it. We have told them you backed them.\n\n` +
        `Your receipt number is ${d.reference}. Keep this email as your receipt.\n\n` +
        `Want to help more? Share ${runner.publicName}'s page with one more person: ${page}`
      : `Thank you, ${first}. Your gift of ${amount}${quoted} to NRIF's Endowment Fund has arrived.\n\n` +
        `It goes to research and innovation in The Gambia, and keeps working for years: an endowment keeps its capital and spends what it earns.\n\n` +
        `Your receipt number is ${d.reference}. Keep this email as your receipt.`;
    await q("insert into messages (booking_id, channel, to_addr, template, subject, body, html) values (null, 'email', $1, 'gift-thanks', $2, $3, $4)", [
      d.donor_email,
      runner ? `Thank you for backing ${runner.publicName}'s run` : "Thank you for your gift to NRIF",
      text,
      giftEmailHtml({
        kind: "thanks",
        text,
        headline: `Thank you${giver ? `, ${firstName(giver)}` : ""}`,
        button: runner ? `See ${firstName(runner.publicName)}'s page` : "Visit Run for Independence",
        link: page ?? site,
        site,
        contact: c,
        gift: { reference: d.reference, amount: `${amount}${quoted}`, runner: runner?.publicName ?? null },
      }),
    ]);
  }

  if (runner && page) {
    const who = shown ?? "Someone";
    const b = await bookingOf(runner.bookingId, runner.fullName);
    const whose = b.own ? "your" : `${firstName(runner.fullName)}'s`;
    const opening = `${who} just backed ${whose} run for Independence.`;
    const rest =
      `Every gift through ${whose} page goes to NRIF's Endowment Fund, for research and innovation in The Gambia. ` +
      `Keep it going: share ${whose} page with the people who have not seen it yet. The goal is at least ${SHARE_GOAL} people.\n\n${page}`;
    // The words in the plain email carry the message; the designed one shows it in its own panel.
    const text = `${opening}${d.message ? ` Their message:\n\n"${d.message}"` : ""}\n\n${rest}`;
    const headline = `${who} backed ${whose} run`;
    await q("insert into messages (booking_id, channel, to_addr, template, subject, body, html) values ($1, 'email', $2, 'gift-runner', $3, $4, $5)", [
      runner.bookingId,
      runner.email,
      headline,
      text,
      giftEmailHtml({
        kind: "runner",
        text: `${opening}\n\n${rest}`,
        headline,
        button: b.own ? "Share my page again" : `Share ${firstName(runner.fullName)}'s page`,
        link: b.link,
        site,
        contact: c,
        gift: { reference: d.reference, amount: null, runner: runner.publicName },
        supporter: { name: who, message: d.message },
      }),
    ]);
  }
  const { sendSoon } = await import("./messages");
  sendSoon(runner?.bookingId);
}

/* ---------- the share nudge ---------- */

type Page = { booking_id: string; slug: string; full_name: string; shares: number; visits: number };

/**
 * Once per booking, from the daily job: paid at least two days ago, before race day, and a runner whose page has reached
 * fewer than 10 people (the higher of times shared and people who opened it). The booking is marked first, so a nudge
 * never goes twice; at most `limit` a day. Returns how many were queued.
 */
export async function queueShareNudges(limit = 200) {
  const due = await q<{ id: string; email: string; reference: string; access_key: string }>(
    `with due as (
       select b.id from bookings b
        where b.status = 'paid' and b.share_nudged_at is null and b.paid_at < now() - interval '2 days'
          and b.paid_at >= $4::timestamptz and current_date < $1::date
          and exists (
            select 1 from participants p
              left join fundraisers f on f.participant_id = p.id
              left join lateral (
                select count(*) filter (where h.kind = 'share') as shares, count(*) filter (where h.kind = 'visit') as visits
                  from fundraiser_hits h where h.fundraiser_id = f.id
              ) h on true
             where p.booking_id = b.id and greatest(coalesce(h.shares, 0), coalesce(h.visits, 0)) < $2)
        order by b.paid_at
        limit $3)
     update bookings b set share_nudged_at = now() from due
      where b.id = due.id and b.share_nudged_at is null
      returning b.id, b.email, b.reference, b.access_key`,
    [RUN.dateISO.slice(0, 10), SHARE_GOAL, limit, BACK_MY_RUN_FROM],
  );
  if (!due.length) return 0;
  const ids = due.map((d) => d.id);
  try {
    // Bookings paid before Back my run began have no pages yet.
    for (const id of ids) await ensureFundraisers(id);
    const pages = await q<Page>(
      `select f.booking_id, f.slug, p.full_name, coalesce(h.shares, 0)::int as shares, coalesce(h.visits, 0)::int as visits
         from fundraisers f join participants p on p.id = f.participant_id
         left join lateral (
           select count(*) filter (where kind = 'share') as shares, count(*) filter (where kind = 'visit') as visits
             from fundraiser_hits where fundraiser_id = f.id
         ) h on true
        where f.booking_id = any($1::uuid[])
        order by f.booking_id, p.position`,
      [ids],
    );
    const byBooking = new Map<string, Page[]>();
    for (const p of pages) byBooking.set(p.booking_id, [...(byBooking.get(p.booking_id) ?? []), p]);

    const site = siteUrl();
    const c = await contact();
    const out: { booking: string; to: string; subject: string; text: string; html: string }[] = [];
    for (const b of due) {
      const list = byBooking.get(b.id);
      if (!list?.length) continue;
      const mail = nudgeEmail(list, shortLink(b.reference, b.access_key), site, c);
      out.push({ booking: b.id, to: b.email, ...mail });
    }
    if (out.length)
      await q(
        `insert into messages (booking_id, channel, to_addr, template, subject, body, html)
         select u.booking, 'email', u.to_addr, 'share-nudge', u.subject, u.body, u.html
           from unnest($1::uuid[], $2::text[], $3::text[], $4::text[], $5::text[]) as u(booking, to_addr, subject, body, html)`,
        [out.map((o) => o.booking), out.map((o) => o.to), out.map((o) => o.subject), out.map((o) => o.text), out.map((o) => o.html)],
      );
    return out.length;
  } catch (e) {
    // Nothing went out: let tomorrow's run try these again.
    await q("update bookings set share_nudged_at = null where id = any($1::uuid[])", [ids]).catch(() => {});
    throw e;
  }
}

function nudgeEmail(pages: Page[], bookingLink: string, site: string, c: Awaited<ReturnType<typeof contact>>) {
  const reached = (p: Page) => Math.max(p.shares, p.visits);
  const url = (p: Page) => `${site}/give/${p.slug}`;
  const first = firstName(pages[0]!.full_name);
  const hello = `Hi ${first}, thank you for running for research and innovation in The Gambia.`;
  const how = "A message to your family on WhatsApp or a post on Facebook is all it takes. Every person who opens your link counts.";

  if (pages.length === 1) {
    const p = pages[0]!;
    const n = Math.min(reached(p), SHARE_GOAL);
    const left = SHARE_GOAL - n;
    const text = `${hello}\n\nYour page has reached ${n} of ${SHARE_GOAL} people so far. ${SHARE_ASK}\n\n${how}\n\nYour page: ${url(p)}`;
    return {
      subject: `Get ${SHARE_GOAL} people behind your run`,
      text,
      html: giftEmailHtml({
        kind: "nudge",
        text,
        headline: n === 0 ? `Get ${SHARE_GOAL} people behind your run` : `${left} more ${plural(left, "person", "people")} to go, ${first}`,
        button: "Share my page",
        link: bookingLink,
        site,
        contact: c,
        progress: { reached: n, goal: SHARE_GOAL },
      }),
    };
  }

  const words = `${hello}\n\nEvery runner in your booking has a page of their own. Share each one with at least ${SHARE_GOAL} people: friends and family give to NRIF's Endowment Fund through them.\n\n${how}`;
  const list = pages.map((p) => `${p.full_name}: ${url(p)} (${Math.min(reached(p), SHARE_GOAL)} of ${SHARE_GOAL} so far)`).join("\n");
  return {
    subject: `Get ${SHARE_GOAL} people behind each runner`,
    text: `${words}\n\n${list}`,
    html: giftEmailHtml({
      kind: "nudge",
      text: words,
      headline: `Get ${SHARE_GOAL} people behind each runner`,
      button: "Share our pages",
      link: bookingLink,
      site,
      contact: c,
      pages: pages.map((p) => ({ name: p.full_name, url: url(p), reached: reached(p), goal: SHARE_GOAL })),
    }),
  };
}
