"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { ArrowClockwise, CheckCircle, CircleNotch, HandHeart, PersonSimpleRun, WarningCircle, WhatsappLogo } from "@phosphor-icons/react";
import type { GiftView } from "@/lib/server/fundraising";
import { PAYMENT_METHODS, type PaymentMethodId } from "@/lib/data";
import { api, ApiError } from "@/lib/client";
import { money } from "@/lib/format";
import { celebrate } from "@/lib/celebrate";
import { recordShare, shareLinks, shareMessage } from "@/lib/give-client";
import { FlagBars } from "@/components/brand";
import { Button, ButtonLink } from "@/components/ui/button";

const EASE = [0.16, 1, 0.3, 1] as const;
type Phase = "checking" | "paid" | "declined" | "waiting" | "missing";

export function GiftThanks() {
  const sp = useSearchParams();
  const [ids, setIds] = useState<{ id: string; t: string } | null>(null);
  const [phase, setPhase] = useState<Phase>("checking");
  const [gift, setGift] = useState<GiftView | null>(null);
  const [busy, setBusy] = useState(false);
  const run = useRef(0);

  const check = useCallback(async (id: string, t: string, tries: number) => {
    const me = ++run.current;
    setPhase("checking");
    for (let i = 0; i < tries; i++) {
      if (me !== run.current) return;
      try {
        const r = await api<{ outcome: "paid" | "declined" | "waiting"; gift: GiftView }>(`/api/give/${id}/check?t=${encodeURIComponent(t)}`, { method: "POST" });
        setGift(r.gift);
        if (r.outcome === "paid" || r.gift.status === "paid") {
          setPhase("paid");
          setTimeout(celebrate, 250);
          return;
        }
        if (r.outcome === "declined") return setPhase("declined");
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return setPhase("missing");
      }
      await new Promise((ok) => setTimeout(ok, 4000));
    }
    if (me === run.current) setPhase("waiting");
  }, []);

  useEffect(() => {
    let id = sp.get("gift") ?? "";
    let t = sp.get("t") ?? "";
    if (!id || !t) {
      try {
        const saved = JSON.parse(sessionStorage.getItem("r4i-gift") ?? "null") as { id: string; t: string } | null;
        if (saved) ({ id, t } = saved);
      } catch {}
    }
    const go = setTimeout(() => {
      if (!id || !t) return setPhase("missing");
      setIds({ id, t });
      check(id, t, 15);
    }, 0);
    return () => clearTimeout(go);
  }, [sp, check]);

  async function retry() {
    if (!ids) return;
    setBusy(true);
    try {
      const r = await api<{ url: string }>(`/api/give/${ids.id}/pay?t=${encodeURIComponent(ids.t)}`, { method: "POST" });
      window.location.href = r.url;
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Could not open the payment page. Please try again.");
      setBusy(false);
    }
  }

  const method = gift ? (PAYMENT_METHODS[gift.method as PaymentMethodId]?.name ?? gift.method) : "";
  const runner = gift?.runner;
  const back = runner ? `/give/${runner.slug}` : "/give";

  return (
    <div className="relative isolate min-h-dvh overflow-hidden bg-navy px-4 pb-16 pt-[calc(var(--header-h)+2.5rem)] text-white sm:px-6">
      <div className="grain absolute inset-0 -z-10" />
      <div aria-hidden className="absolute -right-40 -top-40 -z-10 size-[36rem] rounded-full bg-ember/25 blur-3xl" />
      <div aria-hidden className="absolute -bottom-48 -left-40 -z-10 size-[36rem] rounded-full bg-forest/30 blur-3xl" />
      <div className="mx-auto max-w-xl">
        <AnimatePresence mode="wait">
          {phase === "checking" && (
            <motion.div key="checking" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="py-16 text-center">
              <div className="relative mx-auto size-24">
                <span className="absolute inset-0 animate-spin rounded-full bg-[conic-gradient(#d7141a_0_33%,#1f3c99_33%_66%,#135f40_66%_100%)] [animation-duration:1.6s]" />
                <span className="absolute inset-1.5 grid place-items-center rounded-full bg-navy">
                  <HandHeart weight="fill" className="size-9" />
                </span>
              </div>
              <h1 className="mt-7 font-race text-4xl">Checking your gift…</h1>
              <p className="mt-3 text-white/75">
                {gift && gift.method !== "card"
                  ? `If ${method} is asking you to approve the payment, approve it now. This page carries on by itself.`
                  : "Checking that the payment went through. This takes a few seconds."}
              </p>
            </motion.div>
          )}

          {phase === "paid" && gift && (
            <motion.div key="paid" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: EASE }}>
              <motion.span
                initial={{ scale: 0, rotate: -30 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 260, damping: 16, delay: 0.1 }}
                className="mx-auto grid size-20 place-items-center rounded-full bg-forest ring-8 ring-forest/25"
              >
                <CheckCircle weight="fill" className="size-11" />
              </motion.span>
              <p className="mt-6 text-center font-label text-white/60">Gift received</p>
              <h1 className="mt-2 text-center font-race text-[clamp(2.8rem,12vw,5rem)] leading-[0.92]">
                Thank you{gift.name ? `, ${gift.name.split(" ")[0]}` : ""}!
              </h1>
              <p className="mx-auto mt-4 max-w-md text-center text-lg text-white/80">
                {runner ? (
                  <>
                    You backed <b className="text-white">{runner.firstName}&apos;s</b> run. Your name is on {runner.firstName}&apos;s page now{gift.name ? "" : ", as “Someone”"}, and every dalasi goes to
                    NRIF&apos;s Endowment Fund.
                  </>
                ) : (
                  <>Every dalasi goes to NRIF&apos;s Endowment Fund, for research and innovation in The Gambia.</>
                )}
              </p>

              <div className="mt-8 overflow-hidden rounded-[1.75rem] bg-white text-navy shadow-pop">
                <div className="flex items-center justify-between gap-4 border-b border-dashed border-line px-6 py-5">
                  <div>
                    <p className="font-label text-muted">Your gift</p>
                    <p className="mt-1 font-bib text-4xl tabular">{gift.quoted ? money(gift.quoted.amount, gift.quoted.currency as never, { decimals: gift.quoted.amount % 1 !== 0 }) : money(gift.amount, "GMD")}</p>
                    {gift.quoted && <p className="text-sm text-muted">Charged as {money(gift.amount, "GMD")}</p>}
                  </div>
                  <FlagBars />
                </div>
                <dl className="grid grid-cols-2 gap-4 px-6 py-5 text-sm">
                  <div>
                    <dt className="text-muted">Receipt</dt>
                    <dd className="font-mono font-bold">{gift.reference}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Paid with</dt>
                    <dd className="font-semibold">{method}</dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-muted">To</dt>
                    <dd className="font-semibold">NRIF Endowment Fund{runner ? `, backing ${runner.name}` : ""}</dd>
                  </div>
                </dl>
                <p className="bg-paper px-6 py-3 text-xs text-muted">Only you and NRIF see the amount. If you gave an email, the receipt is on its way.</p>
              </div>

              {runner && <PassOn runner={runner} />}

              <div className="mt-6 flex flex-wrap justify-center gap-3">
                {runner && (
                  <ButtonLink href={back} variant="glass" size="lg">
                    See {runner.firstName}&apos;s page
                  </ButtonLink>
                )}
                <ButtonLink href="/register" variant="glass" size="lg" icon={<PersonSimpleRun weight="fill" className="size-5" />}>
                  Run too
                </ButtonLink>
              </div>
            </motion.div>
          )}

          {(phase === "declined" || phase === "waiting") && (
            <motion.div key={phase} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="py-10 text-center">
              <span className="mx-auto grid size-20 place-items-center rounded-full bg-white/10 ring-1 ring-white/20">
                <WarningCircle weight="fill" className="size-10 text-ember" />
              </span>
              <h1 className="mt-6 font-race text-4xl">{phase === "declined" ? "The payment didn't go through" : "Still waiting to hear"}</h1>
              <p className="mx-auto mt-3 max-w-md text-white/75">
                {phase === "declined"
                  ? "No money was taken. You can try again, with the same or another card or wallet."
                  : `${gift && gift.method !== "card" ? `If you approved it in ${method}, it` : "If the money was taken, it"} can take a minute to come through. You are never charged twice for the same gift.`}
              </p>
              <div className="mt-7 flex flex-wrap justify-center gap-3">
                {phase === "waiting" && ids && (
                  <Button size="lg" variant="flag" icon={<ArrowClockwise weight="bold" className="size-5" />} onClick={() => check(ids.id, ids.t, 6)}>
                    Check again
                  </Button>
                )}
                <Button size="lg" variant={phase === "declined" ? "flag" : "glass"} icon={busy ? <CircleNotch weight="bold" className="size-5 animate-spin" /> : undefined} onClick={retry} disabled={busy}>
                  Try paying again
                </Button>
                <ButtonLink href={back} variant="glass" size="lg">
                  Start a new gift
                </ButtonLink>
              </div>
            </motion.div>
          )}

          {phase === "missing" && (
            <motion.div key="missing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="py-16 text-center">
              <h1 className="font-race text-4xl">We could not find that gift</h1>
              <p className="mt-3 text-white/75">The link may be incomplete. If money was taken, contact NRIF with the receipt or message from your bank or wallet.</p>
              <div className="mt-7 flex justify-center">
                <ButtonLink href="/give" variant="flag" size="lg">
                  Give to the fund
                </ButtonLink>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <p className="mt-10 text-center text-xs text-white/45">
          Questions? <Link href="/help" className="underline">Help</Link>
        </p>
      </div>
    </div>
  );
}

/** The giver passes the runner's page on: one more step toward the runner's 10. */
function PassOn({ runner }: { runner: NonNullable<GiftView["runner"]> }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setUrl(`${window.location.origin}/give/${runner.slug}`), 0);
    return () => clearTimeout(t);
  }, [runner.slug]);
  const text = shareMessage({ name: runner.firstName, event: "Run for Independence", url }, "supporter").replace("running the Run for Independence", "running Run for Independence");
  const links = shareLinks(text, url, `Back ${runner.firstName}'s run`);
  return (
    <a
      href={url ? links.whatsapp : undefined}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => recordShare(runner.slug, "whatsapp")}
      className="mt-5 flex items-center gap-4 rounded-[1.5rem] border border-white/15 bg-white/[0.07] p-4 transition-colors hover:bg-white/[0.12]"
    >
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[#25D366]">
        <WhatsappLogo weight="fill" className="size-7 text-white" />
      </span>
      <span>
        <b className="block">Pass {runner.firstName}&apos;s page on</b>
        <span className="text-sm text-white/70">One message to your group chat helps {runner.firstName} reach 10 people.</span>
      </span>
    </a>
  );
}
