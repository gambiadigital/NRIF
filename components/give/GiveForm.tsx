"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { CircleNotch, HandHeart, Lock, ShieldCheck, WarningCircle } from "@phosphor-icons/react";
import { CURRENCIES, PAYMENT_METHODS, MODEM_METHOD_IDS, type Currency } from "@/lib/data";
import { api, ApiError, useSettings, viaModem } from "@/lib/client";
import { cardChargeGMD, money } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, TextInput } from "@/components/ui/fields";
import { CardBrands, ModemPayMark, PayMark } from "@/components/register/PayMethods";
import { cn } from "@/lib/cn";

/*
 * The gift form: an amount, a way to pay through Modem Pay (card, Wave, Yonna and the other wallets), a name or
 * anonymous, and a few words for the runner. Dalasi by default; a gift in pounds, dollars, euros or kronor is by card
 * and charged its dalasi equivalent. The amount is never shown publicly, only to the giver and NRIF.
 */

const PRESETS: Record<string, number[]> = {
  GMD: [250, 500, 1000, 2500, 5000],
  GBP: [5, 10, 25, 50, 100],
  USD: [5, 15, 30, 60, 120],
  EUR: [5, 10, 25, 50, 100],
  SEK: [50, 100, 250, 500, 1000],
};
const MIN_GMD = 50;
const MIN_CARD_GMD = 100;
const APPROVE: Partial<Record<string, "app" | "code">> = { wave: "app", afrimoney: "app" };

export function GiveForm({ slug, firstName, onDone }: { slug: string | null; firstName?: string; onDone?: () => void }) {
  const { data: settings } = useSettings();
  const [currency, setCurrency] = useState<"GMD" | Currency>("GMD");
  const [amount, setAmount] = useState<number | null>(500);
  const [other, setOther] = useState("");
  const [method, setMethod] = useState<(typeof MODEM_METHOD_IDS)[number]>("wave");
  const [wallet, setWallet] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Abroad (a browser outside The Gambia's time zone): start on card in pounds/dollars, but the giver can switch.
  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
    if (tz && tz !== "Africa/Banjul" && tz !== "Atlantic/Reykjavik" && tz !== "UTC" && !tz.startsWith("Etc/")) {
      const c: Currency = tz.startsWith("America/") ? "USD" : tz === "Europe/London" ? "GBP" : tz === "Europe/Stockholm" ? "SEK" : tz.startsWith("Europe/") ? "EUR" : "USD";
      const t = setTimeout(() => {
        setCurrency(c);
        setAmount(PRESETS[c]![1]!);
        setMethod("card");
      }, 0);
      return () => clearTimeout(t);
    }
  }, []);

  const methods = useMemo(() => MODEM_METHOD_IDS.filter((k) => viaModem(settings, k)), [settings]);
  const usable = methods.length ? methods : (["card", "wave"] as const).filter(() => !settings);
  const wallets = methods.filter((k) => k !== "card");
  const isCard = method === "card";
  const m = PAYMENT_METHODS[method];
  const value = amount ?? (Number(other.replace(/[^\d.]/g, "")) || 0);
  const charged = currency === "GMD" ? Math.ceil(value) : cardChargeGMD(value, currency);
  const min = isCard ? MIN_CARD_GMD : MIN_GMD;
  const tooSmall = value > 0 && charged < min;
  const show = (n: number) => money(n, currency as Currency, { decimals: currency !== "GMD" && n % 1 !== 0 });

  // A gift in another currency is card only.
  useEffect(() => {
    if (currency !== "GMD" && method !== "card") {
      const t = setTimeout(() => setMethod("card"), 0);
      return () => clearTimeout(t);
    }
  }, [currency, method]);
  // If the chosen wallet is not on right now, fall back to the first that is.
  useEffect(() => {
    if (settings && methods.length && !methods.includes(method)) {
      const t = setTimeout(() => setMethod(methods.includes("wave") ? "wave" : methods[0]!), 0);
      return () => clearTimeout(t);
    }
  }, [settings, methods, method]);

  const problems = {
    amount: !value ? "Choose an amount" : tooSmall ? `The smallest gift${isCard ? " by card" : ""} is ${money(min, "GMD")}` : null,
    wallet: !isCard && wallet.length !== 7 ? `Enter the 7 digits of your ${m.name} number` : null,
    name: !anonymous && name.trim().length < 2 ? "Add your name, or give anonymously" : null,
    email: email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? "Check the email address" : null,
  };
  const ok = !Object.values(problems).some(Boolean);

  async function give() {
    setTried(true);
    setError(null);
    if (!ok) return;
    setBusy(true);
    try {
      const r = await api<{ id: string; token: string; reference: string; url: string }>("/api/give", {
        json: {
          slug,
          amount: value,
          currency,
          method,
          phone: isCard ? undefined : { iso: "GM", digits: wallet },
          name: name.trim(),
          email: email.trim(),
          message: message.trim(),
          anonymous,
        },
      });
      try {
        sessionStorage.setItem("r4i-gift", JSON.stringify({ id: r.id, t: r.token }));
      } catch {}
      onDone?.();
      window.location.href = r.url;
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : "Could not start the gift. Please try again.";
      setError(msg);
      toast.error(msg);
      setBusy(false);
    }
  }

  const cta = busy ? (isCard ? "Opening the card page…" : `Opening ${m.name}…`) : value ? `Give ${show(value)}${isCard ? " by card" : ` with ${m.name}`}` : "Choose an amount";

  return (
    <div className="@container space-y-7">
      {/* Amount */}
      <section>
        <div className="mb-3 flex items-end justify-between gap-3">
          <p className="font-label text-muted">Your gift</p>
          <div role="radiogroup" aria-label="Currency" className="flex rounded-full bg-sand p-1 text-xs font-bold">
            {(["GMD", ...CURRENCIES.map((c) => c.code)] as const).map((c) => (
              <button
                key={c}
                role="radio"
                aria-checked={currency === c}
                onClick={() => {
                  setCurrency(c);
                  setAmount(PRESETS[c]![1]!);
                  setOther("");
                }}
                className={cn("h-7 rounded-full px-2.5 transition-colors", currency === c ? "bg-white text-navy shadow-card" : "text-muted hover:text-navy")}
              >
                {c === "GMD" ? "D" : CURRENCIES.find((x) => x.code === c)!.symbol}
                <span className="sr-only">{c}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 @lg:grid-cols-6">
          {PRESETS[currency]!.map((n) => (
            <motion.button
              key={`${currency}${n}`}
              whileTap={{ scale: 0.95 }}
              onClick={() => {
                setAmount(n);
                setOther("");
              }}
              aria-pressed={amount === n}
              className={cn(
                "relative h-14 rounded-2xl border-2 font-bib text-xl tabular transition-colors",
                amount === n ? "border-ember bg-ember text-white shadow-[0_10px_24px_-12px_rgb(215_20_26/0.85)]" : "border-line bg-white text-navy hover:border-line-strong",
              )}
            >
              {currency === "GMD" ? `D${n.toLocaleString("en-GB")}` : show(n)}
            </motion.button>
          ))}
          <label
            className={cn(
              "flex h-14 items-center gap-1 rounded-2xl border-2 bg-white px-3 transition-colors focus-within:border-ember",
              amount === null && other ? "border-ember" : "border-line",
            )}
          >
            <span className="text-sm font-semibold text-muted">{currency === "GMD" ? "D" : CURRENCIES.find((x) => x.code === currency)!.symbol}</span>
            <input
              inputMode="decimal"
              placeholder="Other"
              aria-label="Another amount"
              value={other}
              onFocus={() => setAmount(null)}
              onChange={(e) => {
                setAmount(null);
                setOther(e.target.value.replace(/[^\d.]/g, "").slice(0, 8));
              }}
              className="w-full min-w-0 bg-transparent font-bib text-xl text-navy tabular outline-none placeholder:font-sans placeholder:text-sm placeholder:font-semibold placeholder:text-faint"
            />
          </label>
        </div>
        <AnimatePresence>
          {currency !== "GMD" && value > 0 && (
            <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mt-2.5 text-sm text-muted">
              Charged to your card in Gambian dalasi: <b className="text-navy">{money(charged, "GMD")}</b>. Your bank converts it at its own rate.
            </motion.p>
          )}
        </AnimatePresence>
        {tried && problems.amount && <Err>{problems.amount}</Err>}
      </section>

      {/* Way to give */}
      <section>
        <p className="mb-3 font-label text-muted">Give with</p>
        <div className="grid grid-cols-2 gap-2 @2xl:grid-cols-4">
          {(settings ? methods : usable).map((k) => {
            const off = currency !== "GMD" && k !== "card";
            const on = method === k;
            return (
              <button
                key={k}
                disabled={off}
                onClick={() => setMethod(k)}
                aria-pressed={on}
                className={cn(
                  "flex h-14 items-center gap-2.5 rounded-2xl border-2 bg-white pl-2 pr-3 text-left text-sm font-semibold text-navy transition-all disabled:opacity-35",
                  on ? "border-forest bg-forest-50/60" : "border-line hover:border-line-strong",
                )}
              >
                <PayMark id={k} className="h-8 w-11 shrink-0 rounded-lg" />
                <span className="min-w-0 truncate">{k === "card" ? "Card" : PAYMENT_METHODS[k].name}</span>
              </button>
            );
          })}
        </div>
        {currency !== "GMD" && wallets.length > 0 && <p className="mt-2 text-xs text-muted">Mobile money takes dalasi. Switch to D to give with a wallet.</p>}

        <AnimatePresence mode="wait">
          <motion.div key={method} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }} className="mt-4">
            {isCard ? (
              <div className="rounded-2xl bg-paper p-3.5">
                <CardBrands />
                <p className="mt-2 text-[0.8125rem] text-muted">Visa or Mastercard, debit or credit, from any bank in any country.</p>
              </div>
            ) : (
              <div className="rounded-2xl bg-paper p-3.5">
                <Field label={`Your ${m.name} number`} htmlFor="give-wallet" error={tried ? problems.wallet ?? undefined : undefined}>
                  <TextInput
                    id="give-wallet"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    value={wallet.replace(/^(\d{3})(\d)/, "$1 $2")}
                    onChange={(e) => setWallet(e.target.value.replace(/\D/g, "").replace(/^220(?=\d{7})/, "").slice(0, 7))}
                    leading={<span className="text-sm font-semibold text-muted">+220</span>}
                    className="pl-14 font-semibold tabular tracking-wide"
                    placeholder="7xx xxxx"
                  />
                </Field>
                <p className="mt-2 text-[0.8125rem] text-muted">
                  {APPROVE[method] === "app" ? `${m.name} asks you to approve it in the app.` : `${m.name} sends you a code by SMS to type on the payment page.`}
                </p>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </section>

      {/* From */}
      <section className="space-y-4">
        <p className="font-label text-muted">From</p>
        <Field label="Your name" htmlFor="give-name" hint={slug ? `Shown on ${firstName ?? "the runner"}'s page, without the amount` : undefined} error={tried ? problems.name ?? undefined : undefined}>
          <TextInput id="give-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value.slice(0, 60))} placeholder="e.g. Aunty Fatou" />
        </Field>
        <Checkbox checked={anonymous} onChange={setAnonymous}>
          Give anonymously
          <span className="mt-0.5 block text-sm text-muted">{slug ? `Your name is hidden on the page. ${firstName ?? "The runner"} sees “Someone”.` : "Your name is not shown anywhere."}</span>
        </Checkbox>
        <Field label="Email" htmlFor="give-email" optional hint="For your receipt" error={tried ? problems.email ?? undefined : undefined}>
          <TextInput id="give-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value.slice(0, 120))} placeholder="you@example.com" />
        </Field>
        <Field label={slug ? `A few words for ${firstName ?? "the runner"}` : "A few words"} htmlFor="give-msg" optional aside={<span className="text-xs text-faint tabular">{message.length}/280</span>}>
          <textarea
            id="give-msg"
            value={message}
            onChange={(e) => setMessage(e.target.value.slice(0, 280))}
            rows={3}
            placeholder={slug ? `Go well, ${firstName ?? "runner"}! Proud of you.` : "For Gambian research and innovation"}
            className="block w-full resize-none rounded-2xl border border-line bg-white px-4 py-3 text-[0.9375rem] text-navy outline-none transition-[border-color,box-shadow] placeholder:text-faint focus:border-forest focus:shadow-[0_0_0_4px_rgb(19_95_64/0.12)]"
          />
        </Field>
      </section>

      {error && <Err>{error}</Err>}

      <div>
        <Button
          block
          size="xl"
          variant="flag"
          icon={busy ? <CircleNotch weight="bold" className="size-5 animate-spin" /> : <HandHeart weight="fill" className="size-6" />}
          onClick={give}
          disabled={busy}
        >
          {cta}
        </Button>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-muted">
          <Lock weight="fill" className="size-3.5 text-forest" /> Paid securely through <ModemPayMark className="text-xs" /> to NRIF&apos;s Endowment Fund
        </p>
        <p className="mt-1.5 flex items-center justify-center gap-1.5 text-center text-xs text-faint">
          <ShieldCheck weight="fill" className="size-3.5" /> Every dalasi goes to NRIF. The amount is never shown publicly.
        </p>
      </div>
    </div>
  );
}

function Err({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-2 flex items-start gap-1.5 text-sm font-medium text-ember-600">
      <WarningCircle weight="fill" className="mt-0.5 size-4 shrink-0" />
      {children}
    </p>
  );
}
