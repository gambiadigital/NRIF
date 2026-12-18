import { after } from "next/server";
import { log } from "@/lib/server/db";
import { json, requireAdmin, route } from "@/lib/server/http";
import { backMyRunIntro } from "@/lib/server/giftEmails";
import { flushOutbox } from "@/lib/server/messages";

/*
 * The one email to runners confirmed before Back my run went live, telling them they have a page to share.
 * GET: who it would go to and two samples (one runner, several runners), without writing anything.
 * POST: queue it (once per address, ever) and send it straight away.
 */
export const GET = route(async () => {
  await requireAdmin();
  const { mails } = await backMyRunIntro({ send: false });
  const sample = (m: (typeof mails)[number] | undefined) => (m ? { to: m.to, subject: m.subject, text: m.text, html: m.html, runners: m.runners } : null);
  return json({
    addresses: mails.length,
    bookings: mails.reduce((n, m) => n + m.bookingIds.length, 0),
    runners: mails.reduce((n, m) => n + m.runners, 0),
    recipients: mails.map((m) => ({ to: m.to, references: m.references, runners: m.runners })),
    samples: [sample(mails.find((m) => m.runners === 1)), sample(mails.find((m) => m.runners > 1))].filter(Boolean),
  });
});

export const POST = route(async () => {
  const admin = await requireAdmin();
  const { queued } = await backMyRunIntro({ send: true });
  if (queued) {
    await log("message", `Back my run: the "you have a page" email was queued for ${queued} ${queued === 1 ? "address" : "addresses"} (runners confirmed before the pages went live).`, { actor: admin.name });
    after(() => flushOutbox(60).then(() => undefined, (e) => console.error("share intro", e)));
  }
  return json({ queued });
});
