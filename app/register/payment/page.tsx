"use client";

import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { HandHeart, ShieldCheck, WarningCircle, CreditCard, CircleNotch, CheckCircle, Copy, PaperPlaneTilt, ArrowRight, Receipt, DeviceMobile, ArrowClockwise, ArrowsLeftRight } from "@phosphor-icons/react";
import { PAYMENT_METHODS, type Currency, type PaymentMethodId, type RaceEvent } from "@/lib/data";
import { useBooking, lineItems, total, fmt, DONATION_PRESETS, newParticipant, type PaidOrder, type Phone } from "@/lib/store";
import { cardChargeGMD, money } from "@/lib/format";
import { api, cardFor, useSettings, viaModem } from "@/lib/client";
import { Badge, Field, PhoneField, RadioDot, TextInput } from "@/components/ui/fields";
import { Button } from "@/components/ui/button";
import { StepFooter, StepTitle, SectionCard } from "@/components/register/Shell";
import { PayMark, CardBrands, ModemPayMark } from "@/components/register/PayMethods";
import { PayHow, PAYER_REF, isManualMethod } from "@/components/register/PayHow";
import { cn } from "@/lib/cn";

/** How each wallet asks the payer to approve, on their phone or on Modem Pay's page (Modem Pay's docs, 2026-12-18). */
const APPROVE: Partial<Record<PaymentMethodId, "app" | "code">> = {
  wave: "app",
  afrimoney: "app",
  yonna: "code",
  qmoney: "code",
  aps: "code",
  nafa: "code",
};

/** A Gambian wallet number: 7 digits, typed with or without spaces or the +220. */
const walletDigits = (v: string) =>
  v
    .replace(/\D/g, "")
    .replace(/^220(?=\d{7})/, "")
    .slice(0, 7);

/** What the server says about an order (see orderView in lib/server/orders.ts). */
type OrderView = {
  id: string;
  reference: string;
  residence: "gambia" | "abroad";
  city: string;
  currency: string;
  events: string[];
  donation: number;
  total: number;
  method: PaymentMethodId;
  status: "open" | "claimed" | "paid" | "used" | "cancelled";
  payerReference: string | null;
  booking: { reference: string; key: string; status: string } | null;
};

export default function PaymentPage() {
  return (
    <Suspense fallback={null}>
      <Payment />
    </Suspense>
  );
}

/*
 * Step 2, pay first. The person pays NRIF for the entries chosen at step 1. Card and mobile money (Wave, Yonna,
 * AfriMoney, QMoney, APS, MyNafa) go through Modem Pay and are confirmed at once. Ecobank and Remitly/ACE (and Wave or
 * Yonna if Modem Pay is not taking them) are paid to NRIF's own account, and the payer gives the reference from their
 * receipt for staff to check. Only then do the details steps open. A link with ?order=…&t=… brings a payer back here
 * to carry on, and Modem Pay sends payers back with &card=… (the name is kept from when only cards went through it).
 */
function Payment() {
  const b = useBooking();
  const router = useRouter();
  const sp = useSearchParams();
  const settings = useSettings().data;
  const items = lineItems(b);
  const presets = DONATION_PRESETS[b.currency] ?? DONATION_PRESETS.GMD!;
  const [other, setOther] = useState(b.donation > 0 && !presets.includes(b.donation));
  const cardOk = cardFor(settings, b.currency, b.residence);
  // Through Modem Pay right now: confirmed at once. Wallets are in dalasi, for people in The Gambia.
  const online = (k: PaymentMethodId) => (k === "card" ? cardOk : !!PAYMENT_METHODS[k].wallet && viaModem(settings, k) && b.currency === "GMD");
  const methods = (Object.keys(PAYMENT_METHODS) as PaymentMethodId[]).filter((k) => {
    const m = PAYMENT_METHODS[k];
    if (!(b.residence === "gambia" ? m.home : m.abroad)) return false;
    // Before the settings arrive nothing is known about Modem Pay: wait rather than show Wave's manual steps for a moment.
    if (m.wallet) return settings ? online(k) || isManualMethod(k) : false;
    return k === "card" ? cardOk : true;
  });
  const method = methods.includes(b.payMethod) ? b.payMethod : methods[0]!;
  const auto = online(method);
  const wallet = auto && method !== "card";
  const more = methods.filter((k) => PAYMENT_METHODS[k].more);
  const name = PAYMENT_METHODS[method]?.name ?? "card";
  // The wallets under "Other mobile money" share one tile, named after the first of them.
  const tileOf = (k: PaymentMethodId) => (PAYMENT_METHODS[k].more && more.length ? more[0]! : k);
  const tiles = methods.filter((k) => tileOf(k) === k);
  const sum = total(b);
  const amount = fmt(b, sum);
  // Card is charged in dalasi; from abroad that is the converted amount, shown next to the price in their currency.
  const cardAmount = b.currency === "GMD" ? amount : money(cardChargeGMD(sum, b.currency), "GMD");
  const [payRef, setPayRef] = useState("");
  const [from, setFrom] = useState<Phone>({
    iso: b.contact.phone.iso || "GM",
    digits: "",
  });
  const [walletNo, setWalletNo] = useState(b.contact.phone.iso === "GM" ? walletDigits(b.contact.phone.digits) : "");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  // A Modem Pay payment that has not gone through yet: tries again use the same order and the same way to pay.
  const [openCard, setOpenCard] = useState<{
    id: string;
    token: string;
    method: PaymentMethodId;
  } | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const handled = useRef(false);

  /** Makes the browser's booking match the order the server has, then moves on. */
  function adopt(o: OrderView, token: string) {
    if (o.booking) {
      router.replace(o.booking.status === "paid" ? `/confirmation?ref=${o.booking.reference}&k=${encodeURIComponent(o.booking.key)}` : `/register/pending?ref=${o.booking.reference}&k=${encodeURIComponent(o.booking.key)}`);
      return;
    }
    if (o.status !== "claimed" && o.status !== "paid") return false;
    const s = useBooking.getState();
    const mine =
      s.participants
        .map((p) => p.eventId)
        .sort()
        .join("|") === [...o.events].sort().join("|");
    const order: PaidOrder = {
      id: o.id,
      token,
      reference: o.reference,
      status: o.status,
      method: o.method,
      currency: o.currency as Currency,
      total: o.total,
      payerReference: o.payerReference,
    };
    // A card payment from abroad is charged in dalasi, but prices stay in the person's own currency.
    const shown = o.residence === "abroad" && o.currency === "GMD" ? (s.currency !== "GMD" ? s.currency : "GBP") : (o.currency as Currency);
    s.patch({
      residence: o.residence,
      city: o.city,
      currency: shown,
      donation: o.donation,
      payMethod: o.method,
      order,
      // Same entries as this browser had: keep any names already typed. Otherwise rebuild them from the order.
      participants: mine ? s.participants : o.events.map((ev, i) => (i === 0 ? { ...newParticipant(ev as RaceEvent["id"], true), id: "lead" } : newParticipant(ev as RaceEvent["id"]))),
    });
    return true;
  }

  /**
   * Asks the server (which asks Modem Pay) whether the order is paid. A card answers in seconds; a wallet can take a
   * minute while the payer approves on their phone or types the SMS code, so it is asked for about a minute.
   */
  async function check(id: string, t: string, how: PaymentMethodId) {
    setChecking(true);
    setWaiting(false);
    setError(null);
    try {
      const tries = how === "card" ? 6 : 15;
      for (let i = 0; i < tries; i++) {
        const r = await api<{
          outcome: "paid" | "declined" | "waiting";
          order: OrderView;
        }>(`/api/orders/${id}/card/check?t=${encodeURIComponent(t)}`, {
          method: "POST",
        });
        const label = PAYMENT_METHODS[r.order.method]?.name ?? "card";
        if (r.outcome === "paid") {
          if (adopt(r.order, t)) {
            toast.success("Payment received", {
              description: `${label}: paid. Now add everyone's names and details.`,
            });
            router.push("/register/details");
          }
          return;
        }
        setOpenCard({ id, token: t, method: r.order.method });
        if (r.outcome === "declined") {
          toast.error(`Your ${r.order.method === "card" ? "card" : label} payment did not go through`, {
            description: "Nothing was taken. Try again, or choose another way to pay.",
          });
          return;
        }
        await new Promise((res) => setTimeout(res, 4000));
      }
      setWaiting(true);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setChecking(false);
    }
  }

  // Back from Modem Pay, or a "finish later" link: what does the server say about this order?
  useEffect(() => {
    const id = sp.get("order");
    const t = sp.get("t");
    const card = sp.get("card");
    if (!id || !t || handled.current) return;
    handled.current = true;
    window.history.replaceState(null, "", "/register/payment");
    (async () => {
      try {
        const o = await api<OrderView>(`/api/orders/${id}?t=${encodeURIComponent(t)}`);
        if (o.status !== "open") {
          if (adopt(o, t)) router.push("/register/details");
          return;
        }
        // The page shows the way they chose, ready to try again.
        b.patch({ payMethod: o.method });
        setOpenCard({ id, token: t, method: o.method });
        if (card === "cancelled") {
          toast(`${o.method === "card" ? "Card" : (PAYMENT_METHODS[o.method]?.name ?? "The")} payment cancelled`, {
            description: "Nothing was taken. Try again, or choose another way to pay.",
          });
          return;
        }
        if (card) await check(id, t, o.method);
      } catch (e) {
        toast.error((e as Error).message);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp]);

  const entries = () => {
    const s = useBooking.getState();
    return {
      residence: s.residence,
      city: s.city,
      currency: s.currency,
      events: s.participants.map((p) => p.eventId),
      donation: s.donation,
    };
  };

  /** Card or mobile money: open Modem Pay's page (a new order, or another try at the open one). */
  async function payOnline() {
    setTried(true);
    if (wallet && !openCard && walletNo.length !== 7) return;
    setBusy(true);
    setError(null);
    try {
      const r = openCard
        ? await api<{ url: string }>(`/api/orders/${openCard.id}/card?t=${encodeURIComponent(openCard.token)}`, { method: "POST" })
        : await api<{ url: string }>("/api/orders", {
            json: {
              ...entries(),
              method,
              ...(wallet ? { payerFrom: { iso: "GM", digits: walletNo } } : {}),
            },
          });
      // The browser leaves for Modem Pay's page and comes back to this step.
      window.location.href = r.url;
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  /** Leaves an unpaid Modem Pay order behind (the daily job closes it) so another way to pay can be chosen. */
  function startOver() {
    setOpenCard(null);
    setWaiting(false);
    setError(null);
    setTried(false);
  }

  const ref = isManualMethod(method) && !auto ? PAYER_REF[method] : null;
  const valid = !!ref && payRef.trim().length >= 3 && (ref.from !== "required" || from.digits.length >= 7);

  async function claim() {
    setTried(true);
    if (!ref || !valid) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ order: OrderView; token: string }>("/api/orders", {
        json: {
          ...entries(),
          method,
          payerReference: payRef.trim(),
          ...(ref.from && from.digits.length >= 7 ? { payerFrom: from } : {}),
        },
      });
      adopt(r.order, r.token);
      toast.success("Thank you", {
        description: "Now add everyone's names and details. NRIF checks the payment and your bibs follow by email.",
      });
      router.push("/register/details");
    } catch (e) {
      const msg = (e as Error).message;
      setError(msg);
      toast.error("We could not take that", { description: msg });
    } finally {
      setBusy(false);
    }
  }

  // Paid already: show it, and move on.
  if (b.order) return <PaidAlready />;

  return (
    <div>
      <StepTitle title={`Pay for ${items.length} ${items.length === 1 ? "entry" : "entries"}`} sub="Pay first, then add everyone's names and details. Your entries are booked once the payment is made." />

      <SectionCard>
        <ul className="space-y-2.5">
          {items.map((it) => (
            <li key={it.id} className="flex items-baseline justify-between gap-4 text-[0.9375rem]">
              <span className="text-navy">
                {it.name} <span className="text-muted">· {it.event.name}</span>
              </span>
              <span className="font-semibold text-navy tabular">{fmt(b, it.amount)}</span>
            </li>
          ))}
        </ul>

        <div className="mt-6 border-t border-line pt-5">
          <p className="flex items-center gap-2 font-label text-navy">
            <HandHeart weight="fill" className="size-4 text-ember" /> Add a donation to the Endowment Fund
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {[0, ...presets].map((v) => {
              const on = !other && b.donation === v;
              return (
                <button
                  key={v}
                  onClick={() => {
                    setOther(false);
                    b.patch({ donation: v });
                  }}
                  className={cn(
                    "h-11 rounded-full border px-4 text-[0.9375rem] font-semibold transition-all active:scale-95",
                    on ? "border-forest bg-forest text-white shadow-[0_6px_16px_-8px_rgb(19_95_64/0.8)]" : "border-line bg-white text-navy hover:border-line-strong",
                  )}
                >
                  {v === 0 ? "No thanks" : fmt(b, v).replace(".00", "")}
                </button>
              );
            })}
            <button onClick={() => setOther(true)} className={cn("h-11 rounded-full border px-4 text-[0.9375rem] font-semibold transition-all", other ? "border-forest bg-forest text-white" : "border-line bg-white text-navy hover:border-line-strong")}>
              Other
            </button>
          </div>
          <AnimatePresence initial={false}>
            {other && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="max-w-56 pt-3">
                  <TextInput
                    inputMode="numeric"
                    autoFocus
                    value={b.donation ? String(b.donation) : ""}
                    onChange={(e) =>
                      b.patch({
                        donation: Number(e.target.value.replace(/\D/g, "").slice(0, 7)) || 0,
                      })
                    }
                    leading={<span className="text-sm font-semibold text-muted">{b.currency === "GMD" ? "GMD" : b.currency}</span>}
                    className="pl-14 tabular"
                    placeholder="Amount"
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="mt-6 flex items-end justify-between border-t border-line pt-5">
          <span className="text-lg font-bold text-navy">To pay</span>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={sum} initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }} className="font-bib text-[2.6rem] leading-none text-navy">
              {amount}
            </motion.span>
          </AnimatePresence>
        </div>
      </SectionCard>

      {/* Until the settings arrive it is not known which ways go through Modem Pay: hold the space rather than flash
          the wrong panel (coming back from Modem Pay, the page would otherwise show Ecobank for a moment). */}
      {!settings ? (
        <div aria-busy className="mt-8 space-y-2.5">
          <p className="mb-3 font-label text-muted">Pay with</p>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[5.25rem] animate-pulse rounded-[1.25rem] bg-white shadow-card" />
          ))}
        </div>
      ) : (
        <>
          <p className="mb-3 mt-8 font-label text-muted">Pay with</p>
          <div role="radiogroup" className="space-y-2.5">
            {tiles.map((k) => {
              const isMore = PAYMENT_METHODS[k].more;
              const m = PAYMENT_METHODS[k];
              const on = isMore ? PAYMENT_METHODS[method].more : method === k;
              const fast = online(k);
              const locked = !!openCard && tileOf(openCard.method) !== k;
              return (
                <motion.button
                  layout
                  key={isMore ? "more" : k}
                  role="radio"
                  aria-checked={on}
                  disabled={locked}
                  onClick={() => {
                    b.patch({
                      payMethod: isMore ? (PAYMENT_METHODS[method].more ? method : more[0]!) : k,
                    });
                    setTried(false);
                  }}
                  whileTap={{ scale: 0.99 }}
                  className={cn(
                    "flex w-full items-center gap-4 rounded-[1.25rem] border-2 bg-white p-4 text-left transition-[border-color,box-shadow,background-color] disabled:opacity-50",
                    on ? "border-forest bg-forest-50/40 shadow-[0_10px_30px_-18px_rgb(19_95_64/0.7)]" : "border-transparent shadow-card hover:border-line-strong",
                  )}
                >
                  <RadioDot checked={on} />
                  <PayMark id={isMore ? "more" : k} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold text-navy">{isMore ? "Other mobile money" : k === "ecobank" && b.residence === "abroad" ? "Ecobank, international transfer" : k === "card" ? "Card: Visa or Mastercard" : m.name}</span>
                    {fast ? (
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm text-muted">
                        {isMore ? more.map((x) => PAYMENT_METHODS[x].name).join(", ") : k === "card" ? "Debit or credit" : m.note} · secured by <ModemPayMark className="text-sm" />
                      </span>
                    ) : (
                      <span className="block text-sm text-muted">{m.note}</span>
                    )}
                  </span>
                  {fast && (
                    <Badge tone="forest" className="hidden sm:inline-flex">
                      Confirmed at once
                    </Badge>
                  )}
                </motion.button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            <motion.div key={tileOf(method)} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
              {method === "card" ? (
                <SectionCard className="mt-6" title="Pay by card" icon={<CreditCard weight="bold" className="size-4" />}>
                  <div className="mb-5 rounded-2xl bg-paper p-3 sm:p-4">
                    <CardBrands large />
                    <p className="mt-2 text-[0.8125rem] text-muted">Debit or credit, from any bank. Modem Pay is NRIF&apos;s payment provider in The Gambia.</p>
                    {b.currency !== "GMD" && (
                      <p className="mt-3 rounded-xl bg-white px-3 py-2.5 text-sm text-navy ring-1 ring-line">
                        Your card is charged in Gambian dalasi: <b>{cardAmount}</b> (about {amount}). Your bank converts it at its own rate.
                      </p>
                    )}
                  </div>
                  {checking || waiting ? (
                    <Checking name="card" checking={checking} onAgain={() => openCard && check(openCard.id, openCard.token, openCard.method)} onSwitch={startOver} />
                  ) : (
                    <Steps
                      items={[
                        <>
                          Tap <b>Pay {cardAmount} by card</b>.
                        </>,
                        <>Enter your Visa or Mastercard, debit or credit, on Modem Pay&apos;s secure page.</>,
                        <>You come straight back here to add everyone&apos;s names. Your bibs arrive as soon as you finish.</>,
                      ]}
                    />
                  )}
                  <p className="mt-4 flex items-start gap-2 text-[0.8125rem] text-muted">
                    <ShieldCheck weight="fill" className="mt-0.5 size-4 shrink-0 text-forest" />
                    Your card details go straight to Modem Pay, NRIF&apos;s payment provider. NRIF never sees them.
                  </p>
                </SectionCard>
              ) : wallet ? (
                <SectionCard className="mt-6" title={`Pay with ${name}`} icon={<PayMark id={method} className="h-7 w-10 rounded-lg" />}>
                  {PAYMENT_METHODS[method].more && (
                    <div className="mb-5">
                      <p className="mb-2 text-sm font-semibold text-navy">Which wallet?</p>
                      <div role="radiogroup" aria-label="Mobile money wallet" className="flex flex-wrap gap-2">
                        {more.map((x) => {
                          const sel = method === x;
                          return (
                            <button
                              key={x}
                              role="radio"
                              aria-checked={sel}
                              disabled={!!openCard && openCard.method !== x}
                              onClick={() => b.patch({ payMethod: x })}
                              className={cn(
                                "flex h-12 items-center gap-2.5 rounded-full border-2 pl-1.5 pr-4 text-[0.9375rem] font-semibold transition-all active:scale-95 disabled:opacity-40",
                                sel ? "border-forest bg-forest-50 text-navy" : "border-line bg-white text-navy hover:border-line-strong",
                              )}
                            >
                              <PayMark id={x} className="h-8 w-12 rounded-full" />
                              {PAYMENT_METHODS[x].name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {checking || waiting ? (
                    <Checking name={name} wallet checking={checking} onAgain={() => openCard && check(openCard.id, openCard.token, openCard.method)} onSwitch={startOver} />
                  ) : (
                    <>
                      <Steps
                        items={[
                          openCard ? (
                            <>
                              Tap <b>Try {name} again</b>.
                            </>
                          ) : (
                            <>
                              Enter your {name} number and tap{" "}
                              <b>
                                Pay {amount} with {name}
                              </b>
                              .
                            </>
                          ),
                          APPROVE[method] === "app" ? (
                            <>
                              {name} asks you to approve <b>{amount}</b> to NRIF: open the {name} app on your phone and approve it.
                            </>
                          ) : (
                            <>
                              {name} sends you a code by SMS. Type it on Modem Pay&apos;s page to approve <b>{amount}</b> to NRIF.
                            </>
                          ),
                          <>You come straight back here to add everyone&apos;s names. Your bibs arrive as soon as you finish.</>,
                        ]}
                      />
                      {!openCard && (
                        <div className="mt-5 max-w-xs">
                          <Field label={`Your ${name} number`} htmlFor="walletno" required error={tried && walletNo.length !== 7 ? `Enter the 7 digits of your ${name} number` : undefined}>
                            <TextInput
                              id="walletno"
                              inputMode="numeric"
                              autoComplete="tel-national"
                              value={walletNo.replace(/^(\d{3})(\d)/, "$1 $2")}
                              onChange={(e) => setWalletNo(walletDigits(e.target.value))}
                              leading={<span className="text-sm font-semibold text-muted">+220</span>}
                              className="pl-14 font-semibold tabular tracking-wide"
                              placeholder="7xx xxxx"
                            />
                          </Field>
                        </div>
                      )}
                    </>
                  )}
                  <p className="mt-4 flex items-start gap-2 text-[0.8125rem] text-muted">
                    <ShieldCheck weight="fill" className="mt-0.5 size-4 shrink-0 text-forest" />
                    <span>
                      Paid through <ModemPayMark className="text-[0.8125rem]" />, NRIF&apos;s payment provider. Your PIN and codes stay between you, {name} and Modem Pay.
                    </span>
                  </p>
                </SectionCard>
              ) : (
                <>
                  <SectionCard className="mt-6" title={`1. Pay ${amount}`} icon={<PayMark id={method} className="h-7 w-10 rounded-lg" />}>
                    {isManualMethod(method) && <PayHow method={method} amount={amount} abroad={b.residence === "abroad"} settings={settings} />}
                  </SectionCard>
                  {ref && (
                    <SectionCard className="mt-4" title="2. Tell us about the payment" icon={<Receipt weight="bold" className="size-4" />}>
                      <div className="grid grid-cols-1 gap-4">
                        <Field label={ref.label} htmlFor="payref" required hint={ref.hint} error={tried && payRef.trim().length < 3 ? "Enter the reference from your receipt or message" : undefined}>
                          <TextInput id="payref" value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder={ref.placeholder} className="font-mono" autoComplete="off" maxLength={60} />
                        </Field>
                        {ref.from && (
                          <Field label={ref.fromLabel} htmlFor="payfrom" required={ref.from === "required"} optional={ref.from === "optional"} error={tried && ref.from === "required" && from.digits.length < 7 ? "Enter the number you paid from" : undefined}>
                            <PhoneField id="payfrom" value={from} onChange={setFrom} />
                          </Field>
                        )}
                      </div>
                      <p className="mt-4 flex items-start gap-2 text-[0.8125rem] text-muted">
                        <ShieldCheck weight="fill" className="mt-0.5 size-4 shrink-0 text-forest" />
                        NRIF checks this against its account, then confirms your entries and emails your bib numbers, usually within a working day.
                      </p>
                    </SectionCard>
                  )}
                </>
              )}
            </motion.div>
          </AnimatePresence>

          {openCard && !checking && !waiting && (
            <button onClick={startOver} className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-cobalt hover:underline">
              <ArrowsLeftRight weight="bold" className="size-4" /> Choose another way to pay
            </button>
          )}

          {error && (
            <p className="mt-4 flex items-start gap-2 rounded-2xl bg-ember-50 p-4 text-sm font-medium text-ember-600 ring-1 ring-ember/15">
              <WarningCircle weight="fill" className="mt-0.5 size-4 shrink-0" />
              {error}
            </p>
          )}
        </>
      )}

      <StepFooter back="/register">
        {auto ? (
          <Button
            size="lg"
            variant={method === "card" ? "ink" : undefined}
            icon={busy ? <CircleNotch weight="bold" className="size-5 animate-spin" /> : method === "card" ? <CreditCard weight="bold" className="size-5" /> : <DeviceMobile weight="bold" className="size-5" />}
            onClick={payOnline}
            disabled={busy || checking || !settings}
          >
            {busy ? `Opening ${method === "card" ? "the card page" : name}…` : openCard ? `Try ${method === "card" ? "the card" : name} again` : method === "card" ? `Pay ${cardAmount} by card` : `Pay ${amount} with ${name}`}
          </Button>
        ) : (
          <Button size="lg" icon={busy ? <CircleNotch weight="bold" className="size-5 animate-spin" /> : <PaperPlaneTilt weight="fill" className="size-5" />} onClick={claim} disabled={busy || !ref}>
            {busy ? "Saving…" : "I have paid, continue"}
          </Button>
        )}
      </StepFooter>
    </div>
  );
}

/** Numbered steps, as on every payment panel. */
function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="space-y-3 text-[0.9375rem] text-navy">
      {items.map((x, i) => (
        <li key={i} className="flex items-start gap-3">
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-cobalt text-xs font-bold text-white">{i + 1}</span>
          <span>{x}</span>
        </li>
      ))}
    </ol>
  );
}

/** Back from Modem Pay: checking with it, or still waiting after a while (a wallet approval can take a minute). */
function Checking({ name, wallet, checking, onAgain, onSwitch }: { name: string; wallet?: boolean; checking: boolean; onAgain: () => void; onSwitch: () => void }) {
  if (checking)
    return (
      <div role="status" className="flex items-start gap-3 rounded-2xl bg-navy px-5 py-4 text-[0.9375rem] text-white">
        <CircleNotch weight="bold" className="mt-0.5 size-5 shrink-0 animate-spin" />
        <span>
          {wallet ? `Checking your ${name} payment…` : "Checking your card payment with the bank…"}
          {wallet && <span className="mt-0.5 block text-sm text-white/70">If {name} is asking you to approve it, approve it now. This page carries on by itself.</span>}
        </span>
      </div>
    );
  return (
    <div role="status" className="rounded-2xl bg-paper p-4 ring-1 ring-line">
      <p className="font-semibold text-navy">Still waiting to hear from {wallet ? name : "your bank"}</p>
      <p className="mt-1 text-sm text-muted">{wallet ? `If you approved it, it can take a minute to come through.` : "If the money was taken, it will show here in a minute."} You are never charged twice for the same order.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button size="sm" variant="ink" icon={<ArrowClockwise weight="bold" className="size-4" />} onClick={onAgain}>
          Check again
        </Button>
        <button onClick={onSwitch} className="text-sm font-semibold text-cobalt hover:underline">
          Choose another way to pay
        </button>
      </div>
    </div>
  );
}

/** The entries are paid for (or the payment is claimed): show it, give a way back, and carry on to the details. */
function PaidAlready() {
  const b = useBooking();
  const router = useRouter();
  const o = b.order!;
  const [copied, setCopied] = useState(false);
  const link = typeof window === "undefined" ? "" : `${window.location.origin}/register/payment?order=${o.id}&t=${encodeURIComponent(o.token)}`;
  return (
    <div>
      <StepTitle title={o.status === "paid" ? "Payment received" : "Thank you for paying"} sub="Now add everyone's names and details to finish your registration." />
      <SectionCard>
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-forest-50 text-forest">
            <CheckCircle weight="fill" className="size-7" />
          </span>
          <div className="min-w-0">
            <p className="font-bold text-navy">
              {money(o.total, (o.currency ?? b.currency) as never, {
                decimals: (o.currency ?? b.currency) !== "GMD",
              })}{" "}
              {o.status === "paid" ? `paid by ${o.method === "card" ? "card" : (PAYMENT_METHODS[o.method]?.name ?? o.method)}` : `by ${PAYMENT_METHODS[o.method]?.name ?? o.method}`}
            </p>
            <p className="text-sm text-muted">
              Your booking reference <b className="font-mono text-navy">{o.reference}</b>
              {o.payerReference ? (
                <>
                  {" "}
                  · your payment reference <b className="font-mono text-navy">{o.payerReference}</b>
                </>
              ) : null}
            </p>
          </div>
        </div>
        <div className="mt-5 rounded-2xl bg-paper p-4">
          <p className="text-sm font-semibold text-navy">Need to stop and finish later?</p>
          <p className="mt-1 text-sm text-muted">Keep this link. It brings you back here with your payment.</p>
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-white p-1.5 pl-3">
            <span className="min-w-0 flex-1 truncate font-mono text-xs text-navy">{link.replace(/^https?:\/\//, "")}</span>
            <button
              onClick={() => {
                navigator.clipboard?.writeText(link).catch(() => {});
                setCopied(true);
                toast.success("Link copied");
                setTimeout(() => setCopied(false), 1800);
              }}
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-navy px-3 text-xs font-semibold text-white"
            >
              {copied ? <CheckCircle weight="fill" className="size-4" /> : <Copy weight="bold" className="size-4" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      </SectionCard>
      <StepFooter back="/register">
        <Button size="lg" icon={<ArrowRight weight="bold" className="size-5" />} onClick={() => router.push("/register/details")}>
          Add names and details
        </Button>
      </StepFooter>
    </div>
  );
}
