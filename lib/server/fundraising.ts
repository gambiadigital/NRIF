import "server-only";
import { randomBytes, randomInt, createHash } from "node:crypto";
import { z } from "zod";
import { q, one, log } from "./db";
import { HttpError } from "./http";
import { CURRENCIES, MODEM_METHOD_IDS, PAYMENT_METHODS, RUN, eventById } from "@/lib/data";
import { isModem } from "./cardConfig";
import { gambianWallet, PhoneIn } from "./orders";
import { cardChargeGMD, money, raceDayAge } from "@/lib/format";

/*
 * Back a runner (NRIF, 2026-12-18). Every registered runner gets a page of their own, /give/<slug>, to share with
 * friends and family; they give to NRIF's Endowment Fund through it. Gifts go through Modem Pay (card or mobile money)
 * and are confirmed automatically. The runner is asked to share their link with at least 10 people: the page counts
 * the people who opened it (one per browser) and the times they shared it.
 *
 * Public pages show the runner, their event and the supporters' names and messages, never amounts (NRIF hides money
 * totals in public). The runner sees what came in through their page in My entry.
 */

export const SHARE_GOAL = 10;
/** Back my run began on 18 December 2026. The automatic share reminder only goes to runners confirmed since then;
 * anyone confirmed earlier is only emailed about it if NRIF decides to (they already see their page in My entry). */
export const BACK_MY_RUN_FROM = "2026-12-18T00:00:00Z";
/** When the pages went live (18 December 2026, about 16:05 GMT): confirmation emails from then on carry the runner's page.
 * Runners confirmed before it can be sent the one-off intro email (Admin → Gifts). */
export const BACK_MY_RUN_LIVE = "2026-12-18T16:10:00Z";
/** Modem Pay's smallest payment is GMD 10, and a card payment must be worth at least USD 1 (about GMD 75). */
export const GIFT_MIN_GMD = 50;
export const GIFT_MIN_CARD_GMD = 100;
export const GIFT_MAX_GMD = 500_000;

const SLUG_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
const REF_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** "awa-k7p3": the runner's first name, then four characters so links are unique and hard to guess. */
export function slugFor(fullName: string) {
  const first = (fullName.trim().split(/\s+/)[0] ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .slice(0, 14);
  return `${first || "runner"}-${Array.from({ length: 4 }, () => SLUG_ALPHABET[randomInt(SLUG_ALPHABET.length)]).join("")}`;
}

/**
 * Makes sure every runner in a paid booking has a page. Safe to call any number of times; runners in bookings that are
 * not paid (still waiting for staff, released) get none yet.
 */
export async function ensureFundraisers(bookingId: string) {
  const missing = await q<{ id: string; full_name: string }>(
    `select p.id, p.full_name from participants p join bookings b on b.id = p.booking_id
      where p.booking_id = $1 and b.status = 'paid'
        and not exists (select 1 from fundraisers f where f.participant_id = p.id)
      order by p.position`,
    [bookingId],
  );
  for (const p of missing) {
    for (let i = 0; i < 6; i++) {
      const made = await one(
        "insert into fundraisers (participant_id, booking_id, slug) values ($1, $2, $3) on conflict do nothing returning id",
        [p.id, bookingId, slugFor(p.full_name)],
      );
      if (made) break;
      // Either the slug was taken (try another) or another request made this page first (done).
      if (await one("select 1 from fundraisers where participant_id = $1", [p.id])) break;
    }
  }
}

type FundRow = {
  id: string;
  email: string;
  booking_reference: string;
  slug: string;
  message: string | null;
  participant_id: string;
  booking_id: string;
  full_name: string;
  dob: string;
  event_id: string;
  residence: string;
  city: string | null;
  town: string | null;
  status: string;
  created_at: string;
};

const FUND_SELECT = `select f.id, f.slug, f.message, f.participant_id, f.booking_id, f.created_at,
       p.full_name, to_char(p.dob, 'DD/MM/YYYY') as dob, p.event_id, b.residence, b.city, b.town, b.status, b.email, b.reference as booking_reference
  from fundraisers f join participants p on p.id = f.participant_id join bookings b on b.id = f.booking_id`;

async function fundBySlug(slug: string) {
  if (!/^[a-z]{1,14}-[a-z0-9]{4}$/.test(slug)) return null;
  const f = await one<FundRow>(`${FUND_SELECT} where f.slug = $1`, [slug]);
  // A page closes if the entry was cancelled or released.
  return f && f.status === "paid" ? f : null;
}

/** How a runner is named in public: under 18s by first name only. */
function publicName(fullName: string, dob: string) {
  const age = raceDayAge(dob);
  const parts = fullName.trim().split(/\s+/);
  return age !== null && age < 18 ? parts[0]! : parts.join(" ");
}

/** Where they run: the stadium for the race in Bakau, their own city for the virtual run. */
function whereFor(eventId: string, residence: string, city: string | null) {
  const ev = eventById(eventId);
  if (ev.kind === "virtual") return city ? `${city.split(",")[0]!.trim()}, wherever they are` : "wherever they are";
  return `${RUN.venue}, ${RUN.venueArea}`;
}

export type Supporter = { name: string; message: string | null; at: string };

/** The public page: the runner, their event, their message and who has backed them (names and messages only). */
export async function publicFundraiser(slug: string) {
  const f = await fundBySlug(slug);
  if (!f) return null;
  const ev = eventById(f.event_id);
  const [supporters, count] = await Promise.all([
    q<{ donor_name: string | null; anonymous: boolean; message: string | null; paid_at: string }>(
      "select donor_name, anonymous, message, paid_at from donations where fundraiser_id = $1 and status = 'paid' order by paid_at desc limit 30",
      [f.id],
    ),
    one<{ n: number }>("select count(*)::int as n from donations where fundraiser_id = $1 and status = 'paid'", [f.id]),
  ]);
  const name = publicName(f.full_name, f.dob);
  return {
    slug: f.slug,
    name,
    firstName: name.split(" ")[0]!,
    event: { id: ev.id, name: ev.name, distance: ev.distance, kind: ev.kind },
    where: whereFor(f.event_id, f.residence, f.city),
    abroad: f.residence === "abroad",
    message: f.message,
    supporters: supporters.map((s): Supporter => ({ name: s.anonymous || !s.donor_name ? "Someone" : s.donor_name, message: s.message, at: s.paid_at })),
    supporterCount: count?.n ?? 0,
    runDate: RUN.dateISO,
  };
}
export type PublicFundraiser = NonNullable<Awaited<ReturnType<typeof publicFundraiser>>>;

/**
 * One visit per browser: visitor is a random id kept in the browser (localStorage), stored hashed. Capped per page so
 * a script making up ids cannot fill the table.
 */
export async function recordVisit(slug: string, visitor: string) {
  const f = await fundBySlug(slug);
  if (!f || !/^[A-Za-z0-9_-]{8,64}$/.test(visitor)) return;
  const v = createHash("sha256").update(visitor).digest("hex").slice(0, 32);
  await q(
    `insert into fundraiser_hits (fundraiser_id, kind, visitor)
     select $1, 'visit', $2 where (select count(*) from fundraiser_hits where fundraiser_id = $1 and kind = 'visit') < 2000
     on conflict do nothing`,
    [f.id, v],
  );
}

export const SHARE_CHANNELS = ["whatsapp", "facebook", "x", "email", "sms", "copy", "native", "poster", "qr"] as const;

/** The runner tapped a share button. Counted, at most a few hundred times a page. */
export async function recordShare(slug: string, channel: string) {
  const f = await fundBySlug(slug);
  if (!f) return null;
  const ch = (SHARE_CHANNELS as readonly string[]).includes(channel) ? channel : "copy";
  const n = await one<{ n: number }>("select count(*)::int as n from fundraiser_hits where fundraiser_id = $1 and kind = 'share'", [f.id]);
  if ((n?.n ?? 0) < 500) await q("insert into fundraiser_hits (fundraiser_id, kind, channel) values ($1, 'share', $2)", [f.id, ch]);
  return progressFor(f.id);
}

async function progressFor(fundraiserId: string) {
  const r = await one<{ shares: number; visits: number; supporters: number; raised: string }>(
    `select (select count(*)::int from fundraiser_hits where fundraiser_id = $1 and kind = 'share') as shares,
            (select count(*)::int from fundraiser_hits where fundraiser_id = $1 and kind = 'visit') as visits,
            (select count(*)::int from donations where fundraiser_id = $1 and status = 'paid') as supporters,
            (select coalesce(sum(amount), 0) from donations where fundraiser_id = $1 and status = 'paid') as raised`,
    [fundraiserId],
  );
  const shares = r?.shares ?? 0;
  const visits = r?.visits ?? 0;
  // "Shared with 10 people": whichever is higher, the people who opened the link or the times it was shared.
  const reached = Math.max(shares, visits);
  return { shares, visits, reached, goal: SHARE_GOAL, done: reached >= SHARE_GOAL, supporters: r?.supporters ?? 0, raised: Number(r?.raised ?? 0) };
}

/** The runner's own view of every page in their booking (My entry, the confirmation page): links and progress. */
export async function bookingFundraisers(bookingId: string, site: string) {
  await ensureFundraisers(bookingId);
  const rows = await q<FundRow>(`${FUND_SELECT} where f.booking_id = $1 order by (select position from participants where id = f.participant_id)`, [bookingId]);
  return Promise.all(
    rows.map(async (f) => ({
      participantId: f.participant_id,
      slug: f.slug,
      url: `${site}/give/${f.slug}`,
      fullName: f.full_name,
      name: publicName(f.full_name, f.dob),
      event: { id: f.event_id, name: eventById(f.event_id).name, kind: eventById(f.event_id).kind, distance: eventById(f.event_id).distance },
      where: whereFor(f.event_id, f.residence, f.city),
      message: f.message,
      progress: await progressFor(f.id),
    })),
  );
}
export type RunnerFundraiser = Awaited<ReturnType<typeof bookingFundraisers>>[number];

/** The runner's own words on their page. */
export async function setFundraiserMessage(bookingId: string, participantId: string, message: string) {
  const clean = message.replace(/\s+/g, " ").trim().slice(0, 400);
  const r = await one("update fundraisers set message = $3 where booking_id = $1 and participant_id = $2 returning id", [bookingId, participantId, clean || null]);
  if (!r) throw new HttpError(404, "We could not find that runner's page");
}

/* ---------- giving ---------- */

/** The ways to give: Modem Pay's methods only (card and mobile money), so every gift is confirmed automatically. */
export const GIFT_METHODS = MODEM_METHOD_IDS;
export type GiftMethod = (typeof GIFT_METHODS)[number];

export const GiftIn = z.object({
  slug: z.string().max(24).nullable().default(null),
  amount: z.number().positive("Choose an amount").max(GIFT_MAX_GMD),
  currency: z.enum(["GMD", ...CURRENCIES.map((c) => c.code)] as [string, ...string[]]).default("GMD"),
  method: z.enum(GIFT_METHODS),
  /** The donor's wallet number, for mobile money (+220, 7 digits). */
  phone: PhoneIn.optional(),
  name: z.string().trim().max(60).default(""),
  email: z.preprocess((v) => (typeof v === "string" ? v.trim() : v), z.union([z.literal(""), z.email("Check the email address")]).default("")),
  message: z.string().trim().max(280).default(""),
  anonymous: z.boolean().default(false),
});
export type GiftInput = z.infer<typeof GiftIn>;

async function newGiftReference() {
  for (let i = 0; i < 8; i++) {
    const r = "GIFT-" + Array.from({ length: 5 }, () => REF_ALPHABET[randomInt(REF_ALPHABET.length)]).join("");
    if (!(await one("select 1 from donations where reference = $1", [r]))) return r;
  }
  throw new HttpError(500, "Could not start the gift. Please try again.");
}

/**
 * Records a gift waiting for payment. Dalasi gifts are charged as given; a gift in pounds, dollars, euros or kronor is
 * card only and charged its dalasi equivalent (Modem Pay takes dalasi), rounded up.
 */
export async function createGift(input: GiftInput) {
  const f = input.slug ? await fundBySlug(input.slug) : null;
  if (input.slug && !f) throw new HttpError(404, "This runner's page is not open any more");
  const name = PAYMENT_METHODS[input.method].name;
  if (!isModem(input.method)) throw new HttpError(400, `${name} is not available right now. Choose another way to give.`);
  if (input.currency !== "GMD" && input.method !== "card") throw new HttpError(400, "Gifts in other currencies are by card. Choose card, or give in dalasi.");
  const wallet = input.method === "card" ? null : gambianWallet(input.phone);
  if (input.method !== "card" && !wallet) throw new HttpError(400, `Enter your ${name} number: the 7 digits after +220`);
  const charged = input.currency === "GMD" ? Math.ceil(input.amount) : cardChargeGMD(input.amount, input.currency);
  const min = input.method === "card" ? GIFT_MIN_CARD_GMD : GIFT_MIN_GMD;
  if (charged < min) throw new HttpError(400, `The smallest gift${input.method === "card" ? " by card" : ""} is ${money(min, "GMD")}`);
  if (!input.anonymous && input.name.trim().length < 2) throw new HttpError(400, "Add your name, or give anonymously");
  const reference = await newGiftReference();
  const token = randomBytes(18).toString("base64url");
  const d = await one<{ id: string; reference: string; token: string; amount: string; currency: string; method: string; donor_email: string | null; payer_from: string | null }>(
    `insert into donations (reference, token, fundraiser_id, amount, currency, quoted_amount, quoted_currency, method, donor_name, donor_email, message, anonymous, payer_from)
     values ($1, $2, $3, $4, 'GMD', $5, $6, $7, $8, $9, $10, $11, $12) returning id, reference, token, amount, currency, method, donor_email, payer_from`,
    [
      reference,
      token,
      f?.id ?? null,
      charged,
      input.currency === "GMD" ? null : input.amount,
      input.currency === "GMD" ? null : input.currency,
      input.method,
      input.name.trim() || null,
      input.email ? input.email.toLowerCase() : null,
      input.message.replace(/\s+/g, " ").trim() || null,
      input.anonymous,
      wallet ? `+220${wallet}` : null,
    ],
  );
  return { donation: d!, fundraiser: f ? { slug: f.slug, name: publicName(f.full_name, f.dob) } : null };
}

export type GiftRow = {
  id: string;
  reference: string;
  token: string;
  fundraiser_id: string | null;
  amount: string;
  currency: string;
  quoted_amount: string | null;
  quoted_currency: string | null;
  method: string;
  payer_from: string | null;
  donor_name: string | null;
  donor_email: string | null;
  message: string | null;
  anonymous: boolean;
  status: "open" | "paid" | "cancelled";
  created_at: string;
  paid_at: string | null;
  thanked_at: string | null;
};

export async function giftFor(id: string, token: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id) || !token) return null;
  const d = await one<GiftRow>("select * from donations where id = $1", [id]);
  if (!d || d.token.length !== token.length) return null;
  let diff = 0;
  for (let i = 0; i < token.length; i++) diff |= d.token.charCodeAt(i) ^ token.charCodeAt(i);
  return diff === 0 ? d : null;
}

/** What the donor's thank-you page shows. */
export async function giftView(d: GiftRow) {
  const f = d.fundraiser_id ? await one<FundRow>(`${FUND_SELECT} where f.id = $1`, [d.fundraiser_id]) : null;
  return {
    id: d.id,
    reference: d.reference,
    status: d.status,
    amount: Number(d.amount),
    currency: d.currency,
    quoted: d.quoted_amount ? { amount: Number(d.quoted_amount), currency: d.quoted_currency! } : null,
    method: d.method,
    name: d.anonymous ? null : d.donor_name,
    runner: f ? { slug: f.slug, name: publicName(f.full_name, f.dob), firstName: publicName(f.full_name, f.dob).split(" ")[0]! } : null,
  };
}
export type GiftView = Awaited<ReturnType<typeof giftView>>;

/**
 * Called once Modem Pay has confirmed a gift (from the checkout settle): marks it paid, notes it, and emails the donor
 * a receipt and the runner the good news. Safe to call more than once.
 */
export async function giftPaid(donationId: string, actor: string) {
  // Paid is paid, even after the daily job closed a gift whose payment was slow to land.
  const d = await one<GiftRow>("update donations set status = 'paid', paid_at = coalesce(paid_at, now()) where id = $1 returning *", [donationId]);
  if (!d) return;
  if (d.thanked_at) return;
  const claimed = await one("update donations set thanked_at = now() where id = $1 and thanked_at is null returning id", [donationId]);
  if (!claimed) return;
  const f = d.fundraiser_id ? await one<FundRow>(`${FUND_SELECT} where f.id = $1`, [d.fundraiser_id]) : null;
  const who = d.anonymous || !d.donor_name ? "An anonymous supporter" : d.donor_name;
  const amount = money(Number(d.amount), "GMD");
  await log("gift", `${d.reference}: ${who} gave ${amount}${f ? ` through ${f.full_name}'s page (${f.booking_reference})` : " to the Endowment Fund"}.`, { actor, bookingId: f?.booking_id ?? null });
  const { queueGiftEmails } = await import("./giftEmails");
  await queueGiftEmails(d, f ? { bookingId: f.booking_id, email: f.email, fullName: f.full_name, slug: f.slug, publicName: publicName(f.full_name, f.dob), event: eventById(f.event_id).name } : null).catch((e: unknown) =>
    console.error("gift emails", e),
  );
}
