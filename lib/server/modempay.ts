import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { HttpError } from "@/lib/server/http";
import { one, q, log } from "@/lib/server/db";
import { confirmBooking } from "@/lib/server/bookings";
import { cardCurrencies, cardEnabled, cardTakes, isModem, modemMethods, MODEM_NETWORK, type ModemMethod } from "@/lib/server/cardConfig";
import { PAYMENT_METHODS } from "@/lib/data";

/*
 * Modem Pay (https://docs.modempay.com), NRIF's payment provider in The Gambia: Visa and Mastercard, and since
 * 2026-12-18 Wave and Yonna too (NRIF's partners; NRIF took the other wallets off on 2026-12-20, and Modem Pay is never named on the site). We create a payment intent for the exact
 * amount and send the payer to Modem Pay's hosted checkout. Card: limited to cards. Wallet: Modem Pay can only limit
 * checkout to "wallet" (every wallet), so we give the network and the payer's own wallet number ("direct charge"):
 * Modem Pay asks that wallet for the money straight away and the checkout page shows the approval (an approval in the
 * Wave or AfriMoney app, a code by SMS for the others). Card details, PINs and codes are typed there, never here. Each intent carries a callback_url, so Modem Pay tells us about that payment directly (signed with
 * a hash of our secret key, so no dashboard webhook is needed). We never take the browser's or the callback's word for
 * it: the payment is checked with Modem Pay's verify endpoint before anything is confirmed. The return page, the
 * callback and the daily job all run the same check.
 *
 * A checkout pays one of three things: a booking from the older pay-after flow, a pay-first order, or a gift through a
 * runner's page (lib/server/fundraising.ts). The table keeps its first name, card_payments, for every method.
 *
 * Env: MODEMPAY_SECRET_KEY (sk_live_… or sk_test_…), MODEMPAY_CURRENCIES (default GMD), MODEMPAY_METHODS (default all),
 *      MODEMPAY_WEBHOOK_SECRET (optional: the account webhook's signing secret, if one is set up in the dashboard).
 */

export { cardEnabled, cardCurrencies, cardTakes, modemMethods, isModem };
const API = "https://api.modempay.com/v1";

type ApiError = { message?: string; error?: string; status?: boolean };

async function modem<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${process.env.MODEMPAY_SECRET_KEY}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await res.json().catch(() => ({}))) as T & ApiError;
  if (!res.ok || data.status === false) throw new Error(`Modem Pay ${res.status}: ${data.message ?? data.error ?? "error"}`);
  return data;
}

type Intent = {
  payment_intent_id?: string;
  id?: string;
  intent_secret?: string;
  payment_link?: string;
  amount?: number;
  currency?: string;
  status?: string;
  payment_method?: string | null;
  metadata?: Record<string, unknown>;
};
/**
 * Create wraps the intent in { status: true, message, data }; verify returns the intent itself, whose status is a
 * string such as "successful". Checked against the live API on 2026-11-19.
 */
const unwrap = (r: Intent & { data?: Intent }) => (typeof r.status === "string" || !r.data || typeof r.data !== "object" ? r : r.data);

/** How a method is named in the activity log and on a confirmed booking: "Wave (automatic)". Modem Pay is never named there. */
export const actorFor = (method: string) => `${PAYMENT_METHODS[method as keyof typeof PAYMENT_METHODS]?.short ?? "Card"} (automatic)`;
const label = (method: string) => PAYMENT_METHODS[method as keyof typeof PAYMENT_METHODS]?.short ?? "Card";

type Booking = { id: string; reference: string; total: string | number; currency: string; status: string; email: string; phone: string | null };
type Order = { id: string; reference: string; total: string | number; currency: string; status: string; method: string };

/**
 * Opens one Modem Pay checkout for an amount, limited to the chosen method. Each try is its own order id, RFI-XXXX-C1,
 * -C2 and so on (GIFT-XXXXX-C1 for gifts), and belongs to a booking, a pay-first order or a gift.
 */
async function openCheckout(p: {
  reference: string;
  total: number;
  currency: string;
  method: string;
  /** The payer's wallet number (+220…), for a wallet: Modem Pay asks that wallet for the money at once. */
  phone?: string | null;
  email?: string;
  title?: string;
  description?: string;
  back: string;
  site: string;
  bookingId: string | null;
  payOrder: string | null;
  donationId?: string | null;
}) {
  const method = (p.method || "card") as ModemMethod;
  if (!cardEnabled()) throw new HttpError(503, "Online payments are not switched on yet. Choose another way to pay.");
  if (!isModem(method)) throw new HttpError(400, `${label(method)} is not available online right now. Choose another way to pay.`);
  if (method === "card" ? !cardTakes(p.currency) : p.currency !== "GMD")
    throw new HttpError(400, `${label(method)} payments are taken in ${method === "card" ? cardCurrencies().join(" or ") : "GMD"} only. Choose another way to pay.`);
  const tries = (
    await one<{ n: number }>(
      "select count(*)::int as n from card_payments where (booking_id = $1 and $1 is not null) or (pay_order = $2 and $2 is not null) or (donation_id = $3 and $3 is not null)",
      [p.bookingId, p.payOrder, p.donationId ?? null],
    )
  )!.n;
  if (tries >= 10) throw new HttpError(429, "Too many payment attempts. Contact NRIF and we will help.");
  const orderId = `${p.reference}-C${tries + 1}`;

  const network = MODEM_NETWORK[method];
  // Modem Pay wants a Gambian wallet number without the country code (7 digits).
  const local = p.phone?.replace(/\D/g, "").replace(/^220(?=\d{7}$)/, "") ?? "";
  const base = {
    amount: p.total,
    currency: p.currency,
    title: p.title ?? "Run for Independence 2027",
    description: p.description ?? `Booking ${p.reference}`,
    ...(p.email ? { customer_email: p.email } : {}),
    payment_methods: [network ? "wallet" : "card"],
    metadata: { booking_reference: p.reference, order_id: orderId, method },
    return_url: `${p.back}&card=${encodeURIComponent(orderId)}`,
    cancel_url: `${p.back}&card=cancelled`,
    // Modem Pay only calls public HTTPS addresses. On a local machine the return page and the daily job still settle it.
    ...(/^https:\/\/(?!localhost|127\.)/.test(p.site) ? { callback_url: `${p.site}/api/webhooks/modempay` } : {}),
  };
  const direct = network && /^\d{7}$/.test(local) ? { network, account_number: local, customer_phone: local } : null;
  const fail = (e: unknown) => {
    console.error("modempay create", p.reference, method, e);
    throw new HttpError(502, `The ${label(method)} payment page is not available right now. Try again in a few minutes, or choose another way to pay.`);
  };
  // A wallet (Wave or Yonna) is always asked for the money directly, from the payer's own number. There is no fallback
  // to Modem Pay's page of every wallet: NRIF offers only its partners (NRIF, 2026-12-20).
  if (network && !direct) throw new HttpError(400, `Enter your ${label(method)} number: the 7 digits after +220`);
  const created = await modem<Intent & { data?: Intent }>("POST", "/payments", { data: direct ? { ...base, ...direct } : base }).catch((e) => {
    if (!direct) return fail(e);
    console.error("modempay direct charge", p.reference, method, e);
    throw new HttpError(502, `We could not start the ${label(method)} payment from +220 ${local}. Check that it is your ${label(method)} number, or try again in a few minutes.`);
  });
  const intent = unwrap(created);
  const intentId = intent.payment_intent_id ?? intent.id ?? null;
  if (!intent.payment_link || !intent.intent_secret) throw new HttpError(502, "The payment page did not open. Try again, or choose another way to pay.");

  // session_id holds Modem Pay's intent id, success_indicator its intent_secret (used to verify; never sent to browsers).
  await one(
    `insert into card_payments (order_id, booking_id, pay_order, donation_id, method, session_id, success_indicator, amount, currency)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning order_id`,
    [orderId, p.bookingId, p.payOrder, p.donationId ?? null, method, intentId, intent.intent_secret, p.total, p.currency],
  );
  await log("card", `${p.reference}: ${label(method)} checkout ${orderId} opened for ${p.currency} ${p.total}.`, { bookingId: p.bookingId });
  return { orderId, url: intent.payment_link };
}

/** Card checkout for a booking made before pay-first (bookings still waiting from the older flow). */
export async function startCardPayment(b: Booking, opts: { back: string; site: string }) {
  if (b.status !== "pending") throw new HttpError(409, "This booking is not waiting for payment");
  return openCheckout({ reference: b.reference, total: Number(b.total), currency: b.currency, method: "card", email: b.email, back: opts.back, site: opts.site, bookingId: b.id, payOrder: null });
}

/** Modem Pay checkout for a pay-first order (card or mobile money): the payer pays, comes back, then fills in the details. */
export async function startOrderCheckout(o: Order & { payer_from?: string | null }, opts: { back: string; site: string }) {
  if (o.status !== "open") throw new HttpError(409, o.status === "paid" ? "This payment has already gone through" : "This payment is not waiting to be paid");
  await notStillPaying("pay_order", o.id);
  return openCheckout({ reference: o.reference, total: Number(o.total), currency: o.currency, method: o.method, phone: o.payer_from, back: opts.back, site: opts.site, bookingId: null, payOrder: o.id });
}
/** The name it had when only cards went through Modem Pay. */
export const startOrderCard = startOrderCheckout;

/**
 * Before another try: if the last checkout was paid after all, or is still going through (a wallet waiting for its SMS
 * code or app approval), opening a new one could take the money twice. Stop and say so instead.
 */
async function notStillPaying(where: "pay_order" | "donation_id", id: string) {
  const last = await one<{ order_id: string; created_at: string }>(`select order_id, created_at from card_payments where ${where} = $1 order by created_at desc limit 1`, [id]);
  if (!last) return;
  const outcome = await settleCardOrder(last.order_id).catch(() => "waiting" as const);
  if (outcome === "paid") throw new HttpError(409, "This payment has already gone through. Refresh the page to carry on.");
  const r = await one<{ result: string | null }>("select result from card_payments where order_id = $1", [last.order_id]);
  if (r?.result === "processing" && Date.now() - new Date(last.created_at).getTime() < 10 * 60_000)
    throw new HttpError(409, "Your last payment is still going through. Approve it on your phone, or wait a minute and check again.");
}

/** Modem Pay checkout for a gift through a runner's page (or straight to the fund). */
export async function startGiftCheckout(
  d: { id: string; reference: string; amount: string | number; method: string; donor_email?: string | null; payer_from?: string | null },
  who: string | null,
  opts: { back: string; site: string },
) {
  await notStillPaying("donation_id", d.id);
  return openCheckout({
    reference: d.reference,
    total: Number(d.amount),
    currency: "GMD",
    method: d.method,
    phone: d.payer_from,
    email: d.donor_email ?? undefined,
    title: "Run for Independence 2027",
    description: who ? `A gift to NRIF's Endowment Fund through ${who}'s run` : "A gift to NRIF's Endowment Fund",
    back: opts.back,
    site: opts.site,
    bookingId: null,
    payOrder: null,
    donationId: d.id,
  });
}

export type CardOutcome = "paid" | "declined" | "waiting";

/**
 * Asks Modem Pay about one checkout and, if it was paid in full, records a receipt. A booking's payment confirms the
 * booking; a pay-first order's payment marks the order paid (the booking is confirmed when its details come in); a
 * gift is marked paid and the thank-you emails go out. Safe to run any number of times: the receipt is unique per
 * checkout, confirm_booking returns the same bibs and a gift is thanked once.
 */
export async function settleCardOrder(orderId: string): Promise<CardOutcome> {
  const row = await one<{
    order_id: string;
    booking_id: string | null;
    pay_order: string | null;
    donation_id: string | null;
    method: string;
    session_id: string | null;
    success_indicator: string;
    amount: string;
    currency: string;
    status: string;
  }>("select order_id, booking_id, pay_order, donation_id, method, session_id, success_indicator, amount, currency, status from card_payments where order_id = $1", [orderId]);
  if (!row) return "waiting";
  if (row.status === "paid") return "paid";

  const intent = unwrap(await modem<Intent & { data?: Intent }>("GET", `/payments/verify?intent_secret=${encodeURIComponent(row.success_indicator)}`));
  const status = (intent.status ?? "").toLowerCase();
  const amount = Number(intent.amount ?? 0);
  if (status !== "successful" || amount + 0.005 < Number(row.amount) || (intent.currency && intent.currency !== row.currency)) {
    await q("update card_payments set result = $2, checked_at = now() where order_id = $1", [orderId, status || "unknown"]);
    return ["failed", "cancelled", "canceled", "expired", "declined"].includes(status) ? "declined" : "waiting";
  }

  // On a checkout that offered every wallet, the payer may have picked another one: keep the one they used.
  const used = (intent.payment_method ?? "").toLowerCase();
  const method = used && used !== row.method && (modemMethods() as string[]).includes(used) ? used : row.method;
  if (method !== row.method) await q("update card_payments set method = $2 where order_id = $1", [orderId, method]);
  const how = label(method);
  const actor = actorFor(method);
  const gift = row.donation_id ? await one<{ id: string; reference: string }>("select id, reference from donations where id = $1", [row.donation_id]) : null;
  const order = row.pay_order ? await one<{ id: string; reference: string; status: string; booking_id: string | null }>("select id, reference, status, booking_id from orders where id = $1", [row.pay_order]) : null;
  if (gift) await q("update donations set method = $2 where id = $1 and status <> 'paid'", [gift.id, method]);
  const bookingId = row.booking_id ?? order?.booking_id ?? null;
  const b = bookingId ? await one<{ id: string; reference: string; status: string; total: string; currency: string }>("select id, reference, status, total, currency from bookings where id = $1", [bookingId]) : null;
  const receipt = await one<{ id: string }>(
    `insert into receipts (method, amount, currency, reference_given, external_id, payer, note, auto, created_by)
     values ($1, $2, $3, $4, $5, $6, $7, true, 'modempay')
     on conflict (external_id) do nothing returning id`,
    [method, amount, row.currency, b?.reference ?? order?.reference ?? gift?.reference ?? null, `modem:${row.session_id ?? orderId}`, actor, `${gift ? "Gift" : "Order"} ${orderId}`],
  );
  const receiptId = receipt?.id ?? (await one<{ id: string }>("select id from receipts where external_id = $1", [`modem:${row.session_id ?? orderId}`]))?.id ?? null;
  await q("update card_payments set status = 'paid', result = 'successful', receipt_id = $2, checked_at = now() where order_id = $1", [orderId, receiptId]);

  if (gift) {
    // A gift: no booking to confirm. Matched to itself so it never shows as an unmatched receipt.
    if (receiptId) await q("update receipts set status = 'matched', matched_by = 'modempay', matched_at = now() where id = $1 and status = 'unmatched'", [receiptId]);
    const { giftPaid } = await import("@/lib/server/fundraising");
    await giftPaid(gift.id, actor);
    return "paid";
  }
  if (order && !b) {
    // Paid before the details: the order is ready for them. The booking is confirmed when it is created.
    // A slow payment can land after the daily job closed the order: it is paid all the same.
    await q("update orders set status = 'paid', paid_at = now(), method = $2 where id = $1 and status in ('open', 'cancelled')", [order.id, method]);
    await log("card", `${order.reference}: ${how} payment of ${row.currency} ${amount} received (${orderId}). Details to follow.`, { actor });
    return "paid";
  }
  // Money taken on the spot, so a payment that lands just after the hold ran out still gets its place.
  if (b && (b.status === "pending" || b.status === "released") && b.currency === row.currency && amount + 0.005 >= Number(b.total)) {
    await confirmBooking(b.id, receiptId, actor, true);
  } else if (receipt) {
    await log("receipt", `${how} payment ${orderId} of ${row.currency} ${amount} for ${b?.reference ?? order?.reference ?? "an unknown booking"} needs checking by hand.`);
  }
  return "paid";
}

async function settleLatest(where: "booking_id" | "pay_order" | "donation_id", id: string): Promise<CardOutcome> {
  const rows = await q<{ order_id: string }>(`select order_id from card_payments where ${where} = $1 and created_at > now() - interval '7 days' order by created_at desc limit 3`, [id]);
  // Any of them paid wins; otherwise the newest decides (an older declined try says nothing about the one in flight).
  let outcome: CardOutcome = "waiting";
  for (const [i, r] of rows.entries()) {
    const o = await settleCardOrder(r.order_id);
    if (o === "paid") return "paid";
    if (i === 0) outcome = o;
  }
  return outcome;
}

/** Checks the booking's recent checkouts, newest first. Used when the payer comes back from Modem Pay. */
export const settleBookingCards = (bookingId: string) => settleLatest("booking_id", bookingId);

/** The same for a pay-first order. */
export const settleOrderCards = (payOrder: string) => settleLatest("pay_order", payOrder);

/** The same for a gift. */
export const settleGiftCheckouts = (donationId: string) => settleLatest("donation_id", donationId);

/** The daily sweep: any open checkout from the last week the payer never came back from. */
export async function settleOpenCards() {
  if (!cardEnabled()) return 0;
  const rows = await q<{ order_id: string }>("select order_id from card_payments where status = 'open' and created_at > now() - interval '7 days' order by created_at limit 100");
  let paid = 0;
  for (const r of rows) {
    try {
      if ((await settleCardOrder(r.order_id)) === "paid") paid++;
    } catch (e) {
      console.error("checkout sweep", r.order_id, e);
    }
  }
  return paid;
}

/** The checkout a Modem Pay event is about, from its intent id or our own order id in metadata. */
export async function orderForEvent(payload: { payment_intent_id?: string; metadata?: { order_id?: string } }) {
  if (payload.metadata?.order_id) return payload.metadata.order_id;
  if (!payload.payment_intent_id) return null;
  return (await one<{ order_id: string }>("select order_id from card_payments where session_id = $1", [payload.payment_intent_id]))?.order_id ?? null;
}

/**
 * x-modem-signature is an HMAC-SHA512 of the raw body. Per-payment callbacks are signed with sha256(secret key) as
 * lowercase hex; the account webhook (if NRIF sets one up) with its own signing secret.
 */
export function signatureValid(raw: string, header: string | null) {
  if (!header) return false;
  const keys = [
    process.env.MODEMPAY_SECRET_KEY && createHash("sha256").update(process.env.MODEMPAY_SECRET_KEY).digest("hex"),
    process.env.MODEMPAY_WEBHOOK_SECRET,
  ].filter(Boolean) as string[];
  const got = header.trim();
  return keys.some((k) => {
    const mac = createHmac("sha512", k).update(raw).digest();
    return [mac.toString("hex"), mac.toString("base64")].some((exp) => exp.length === got.length && timingSafeEqual(Buffer.from(exp), Buffer.from(got)));
  });
}
