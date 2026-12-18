"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import { toast } from "sonner";
import { CalendarBlank, MapPin, PersonSimpleRun, HandHeart, Quotes, ShareNetwork, WhatsappLogo, Link as LinkIcon, Flask, Plant, GraduationCap, ArrowDown } from "@phosphor-icons/react";
import type { PublicFundraiser } from "@/lib/server/fundraising";
import { RUN } from "@/lib/data";
import { recordShare, recordVisit, shareLinks, shareMessage, photoFor } from "@/lib/give-client";
import { Countdown } from "@/components/Countdown";
import { FlagBars } from "@/components/brand";
import { ButtonLink } from "@/components/ui/button";
import { GiveForm } from "./GiveForm";
import { cn } from "@/lib/cn";

const EASE = [0.16, 1, 0.3, 1] as const;
const TONES = ["bg-ember", "bg-royal", "bg-forest", "bg-navy", "bg-cobalt"];

function initials(name: string) {
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? (p[p.length - 1]?.[0] ?? "") : "")).toUpperCase() || "?";
}

function ago(iso: string) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  const d = Math.round(s / 86400);
  return d === 1 ? "yesterday" : d < 30 ? `${d} days ago` : new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function RunnerPage({ f }: { f: PublicFundraiser }) {
  const virtual = f.event.kind === "virtual";
  const photo = photoFor(f.slug, virtual);
  const [url, setUrl] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setUrl(`${window.location.origin}/give/${f.slug}`), 0);
    recordVisit(f.slug);
    return () => clearTimeout(t);
  }, [f.slug]);

  const when = virtual ? `${RUN.virtualWindow} 2027` : RUN.dateShort;

  return (
    <div className="bg-paper">
      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-navy text-white">
        <motion.div initial={{ scale: 1.1 }} animate={{ scale: 1 }} transition={{ duration: 2.2, ease: EASE }} className="absolute inset-0 -z-10">
          <Image src={photo} alt="" fill priority sizes="100vw" className="object-cover" />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(11_27_58/0.75)_0%,rgb(11_27_58/0.35)_40%,rgb(11_27_58/0.96)_100%)]" />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(11_27_58/0.8)_0%,transparent_70%)]" />
          <div className="grain absolute inset-0" />
        </motion.div>

        <div className="mx-auto max-w-[88rem] px-4 pb-14 pt-[calc(var(--header-h)+3rem)] sm:px-6 sm:pb-20 lg:px-10 lg:pt-[calc(var(--header-h)+5rem)]">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.8, ease: EASE }}
            className="mb-6 inline-flex items-center gap-3 rounded-full border border-white/20 bg-white/10 py-1.5 pl-3 pr-4 backdrop-blur-md"
          >
            <FlagBars />
            <span className="font-label text-white/90">Back my run · {RUN.name} {RUN.edition}</span>
          </motion.div>

          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:gap-8">
            <motion.div
              initial={{ opacity: 0, scale: 0.6, rotate: -8 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              transition={{ delay: 0.3, type: "spring", stiffness: 220, damping: 18 }}
              className="relative size-24 shrink-0 sm:size-32"
            >
              <span className="absolute -inset-1.5 rounded-full bg-[conic-gradient(#d7141a_0_33%,#1f3c99_33%_66%,#135f40_66%_100%)]" />
              <span className="absolute -inset-0.5 rounded-full bg-navy" />
              <span className="relative grid size-full place-items-center rounded-full bg-white font-race text-4xl text-navy sm:text-5xl">{initials(f.name)}</span>
              <span className="absolute -bottom-1 -right-1 grid size-10 place-items-center rounded-full bg-ember ring-4 ring-navy">
                <PersonSimpleRun weight="fill" className="size-5 text-white" />
              </span>
            </motion.div>
            <div className="min-w-0">
              <h1 className="font-race text-[clamp(2.8rem,10vw,7.5rem)] leading-[0.9]">
                {["Back", `${f.firstName}'s run`].map((l, i) => (
                  <span key={l} className="block overflow-hidden pb-[0.04em] pr-[0.1em]">
                    <motion.span className="block" initial={{ y: "108%" }} animate={{ y: "0%" }} transition={{ duration: 1, delay: 0.35 + i * 0.1, ease: EASE }}>
                      {l}
                    </motion.span>
                  </span>
                ))}
              </h1>
              <motion.span
                aria-hidden
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 1, delay: 0.8, ease: EASE }}
                className="mt-2 block h-2 w-full max-w-[18rem] origin-left -skew-x-[24deg] flag-rule sm:h-3 sm:max-w-[28rem]"
              />
            </div>
          </div>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.7, duration: 0.9, ease: EASE }}
            className="mt-7 max-w-2xl text-lg leading-relaxed text-white/85 sm:text-xl"
          >
            <b className="text-white">{f.name}</b> is {f.event.id === "heritage" ? "walking" : "running"} the <b className="text-white">{f.event.name}</b> for research and innovation in The Gambia. Back the run with a gift to NRIF&apos;s
            Endowment Fund.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.8, duration: 0.9, ease: EASE }}
            className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[0.9375rem] text-white/85"
          >
            {[
              { icon: CalendarBlank, bg: "bg-ember", t: when },
              { icon: MapPin, bg: "bg-royal", t: f.where },
              { icon: PersonSimpleRun, bg: "bg-forest", t: f.event.distance },
            ].map((x) => (
              <span key={x.t} className="flex items-center gap-2">
                <span className={`grid size-6 shrink-0 place-items-center rounded-full ${x.bg} ring-1 ring-white/25`}>
                  <x.icon weight="bold" className="size-3.5 text-white" />
                </span>
                {x.t}
              </span>
            ))}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.9, duration: 0.9, ease: EASE }}
            className="mt-8 flex flex-wrap items-end justify-between gap-6"
          >
            <div className="flex flex-wrap gap-3">
              <ButtonLink href="#give" variant="flag" size="xl" icon={<HandHeart weight="fill" className="size-6" />} className="animate-pulse-ring">
                Back {f.firstName}
              </ButtonLink>
              <PassItOn f={f} url={url} tone="glass" />
            </div>
            <div className="rounded-[1.5rem] border border-white/15 bg-navy/45 px-5 py-4 backdrop-blur-xl">
              <p className="font-label text-white/60">{virtual ? "The virtual run opens in" : "The start gun is in"}</p>
              <Countdown compact className="mt-2" />
            </div>
          </motion.div>
        </div>
      </section>

      {/* Body */}
      <div className="mx-auto grid max-w-[88rem] grid-cols-1 gap-8 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-[1fr_30rem] lg:gap-12 lg:px-10">
        <div className="@container min-w-0 space-y-8">
          <motion.figure
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.7, ease: EASE }}
            className="relative overflow-hidden rounded-[2rem] bg-white p-7 shadow-card sm:p-9"
          >
            <Quotes weight="fill" className="absolute -right-3 -top-3 size-28 text-sand" aria-hidden />
            <blockquote className="relative text-xl font-semibold leading-snug text-navy sm:text-2xl">
              {f.message ||
                (virtual
                  ? `I'm running for The Gambia from ${f.where.replace(/, wherever they are$/, "") || "abroad"}. Every gift backs Gambian research and innovation. Will you back my run?`
                  : `I'm running on ${RUN.dateLong} for research and innovation in The Gambia. Every gift backs NRIF's Endowment Fund. Will you back my run?`)}
            </blockquote>
            <figcaption className="relative mt-5 flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-full bg-navy font-bold text-white">{initials(f.name)}</span>
              <span>
                <b className="block text-navy">{f.name}</b>
                <span className="text-sm text-muted">{f.event.name}</span>
              </span>
            </figcaption>
          </motion.figure>

          <Supporters f={f} />

          <section className="overflow-hidden rounded-[2rem] bg-navy p-7 text-white sm:p-9">
            <p className="font-label text-white/60">Where your gift goes</p>
            <h2 className="mt-2 font-race text-4xl sm:text-5xl">One Day, One Nation</h2>
            <p className="mt-3 max-w-xl text-white/80">
              Every dalasi goes to the Endowment Fund of the National Research &amp; Innovation Fund (NRIF): money that keeps working, year after year, for Gambian research and the people
              doing it.
            </p>
            <div className="mt-6 grid grid-cols-1 gap-3 @2xl:grid-cols-3">
              {[
                { icon: Flask, t: "Research", s: "Gambian scientists answering Gambian questions", bg: "bg-ember" },
                { icon: Plant, t: "Innovation", s: "Ideas from here, built here, for here", bg: "bg-royal" },
                { icon: GraduationCap, t: "People", s: "Students and young researchers backed to stay and grow", bg: "bg-forest" },
              ].map((x) => (
                <div key={x.t} className="rounded-2xl bg-white/[0.07] p-4 ring-1 ring-white/10">
                  <span className={cn("grid size-9 place-items-center rounded-xl", x.bg)}>
                    <x.icon weight="fill" className="size-5" />
                  </span>
                  <b className="mt-3 block">{x.t}</b>
                  <span className="text-sm text-white/70">{x.s}</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside id="give" className="scroll-mt-[calc(var(--header-h)+1rem)]">
          <div className="lg:sticky lg:top-[calc(var(--header-h)+1.5rem)]">
            <div className="overflow-hidden rounded-[2rem] bg-white shadow-lift">
              <div className="relative bg-ember px-6 py-5 text-white sm:px-7">
                <p className="font-label text-white/75">Back {f.firstName}</p>
                <p className="mt-1 font-race text-3xl">Give to the fund</p>
                <HandHeart weight="fill" className="absolute right-5 top-1/2 size-14 -translate-y-1/2 text-white/20" aria-hidden />
              </div>
              <div className="p-6 sm:p-7">
                <GiveForm slug={f.slug} firstName={f.firstName} />
              </div>
            </div>
            <p className="mt-4 text-center text-sm text-muted">
              Want to run too?{" "}
              <Link href="/register" className="font-semibold text-forest hover:underline">
                Sign up for {RUN.name}
              </Link>
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Supporters({ f }: { f: PublicFundraiser }) {
  const n = f.supporterCount;
  return (
    <section>
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <p className="font-label text-muted">Supporters</p>
          <h2 className="mt-1 font-race text-3xl text-navy sm:text-4xl">
            {n === 0 ? `Be the first to back ${f.firstName}` : `${n} ${n === 1 ? "person has" : "people have"} backed ${f.firstName}`}
          </h2>
        </div>
        {n > 0 && (
          <div className="hidden -space-x-2 @xl:flex">
            {f.supporters.slice(0, 5).map((s, i) => (
              <span key={i} className={cn("grid size-10 place-items-center rounded-full text-sm font-bold text-white ring-4 ring-paper", TONES[i % TONES.length])}>
                {s.name === "Someone" ? <HandHeart weight="fill" className="size-4" /> : initials(s.name)}
              </span>
            ))}
          </div>
        )}
      </div>
      {n === 0 ? (
        <a href="#give" className="group flex items-center gap-4 rounded-[1.5rem] border-2 border-dashed border-line-strong bg-white/60 p-6 transition-colors hover:border-ember hover:bg-white">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-ember-50 text-ember transition-transform group-hover:scale-110">
            <HandHeart weight="fill" className="size-6" />
          </span>
          <span>
            <b className="block text-navy">Your name could be first here</b>
            <span className="text-sm text-muted">Gifts show your name and message. The amount is never shown.</span>
          </span>
          <ArrowDown weight="bold" className="ml-auto size-5 text-muted lg:-rotate-90" />
        </a>
      ) : (
        <ul className="grid grid-cols-1 gap-3 @xl:grid-cols-2">
          {f.supporters.map((s, i) => (
            <motion.li
              key={`${s.at}${i}`}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: Math.min(i, 6) * 0.05, duration: 0.5, ease: EASE }}
              className="flex gap-3 rounded-[1.25rem] bg-white p-4 shadow-card"
            >
              <span className={cn("grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold text-white", TONES[i % TONES.length])}>
                {s.name === "Someone" ? <HandHeart weight="fill" className="size-4" /> : initials(s.name)}
              </span>
              <span className="min-w-0">
                <span className="flex items-baseline gap-2">
                  <b className="truncate text-navy">{s.name}</b>
                  <span className="shrink-0 text-xs text-faint" suppressHydrationWarning>
                    {ago(s.at)}
                  </span>
                </span>
                {s.message ? <span className="mt-0.5 block text-[0.9375rem] text-navy/80">{s.message}</span> : <span className="mt-0.5 block text-sm text-muted">Backed {f.firstName}&apos;s run</span>}
              </span>
            </motion.li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** For a supporter: send the page on, with WhatsApp first (how most of The Gambia shares). */
function PassItOn({ f, url, tone }: { f: PublicFundraiser; url: string; tone: "glass" | "line" }) {
  const text = shareMessage({ name: f.firstName, event: f.event.name, url, virtual: f.event.kind === "virtual" }, "supporter");
  const links = shareLinks(text, url, `Back ${f.firstName}'s run`);
  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: `Back ${f.firstName}'s run`, text, url });
        recordShare(f.slug, "native");
      } catch {}
      return;
    }
    await navigator.clipboard?.writeText(url).catch(() => {});
    recordShare(f.slug, "copy");
    toast.success("Link copied", { description: "Paste it into a chat to pass it on." });
  }
  const btn = tone === "glass" ? "border border-white/25 bg-white/10 text-white backdrop-blur-md hover:bg-white/20" : "border border-line-strong bg-white text-navy hover:bg-paper";
  return (
    <div className="flex gap-2">
      <a
        href={url ? links.whatsapp : undefined}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => recordShare(f.slug, "whatsapp")}
        className={cn("flex h-16 items-center gap-2 rounded-full px-6 text-lg font-semibold transition-colors", btn)}
      >
        <WhatsappLogo weight="fill" className="size-6 text-[#25D366]" /> <span className="hidden sm:inline">Pass it on</span>
      </a>
      <button onClick={share} aria-label="Share this page" className={cn("grid size-16 place-items-center rounded-full transition-colors", btn)}>
        {typeof navigator !== "undefined" && "share" in navigator ? <ShareNetwork weight="bold" className="size-6" /> : <LinkIcon weight="bold" className="size-6" />}
      </button>
    </div>
  );
}

export function RunnerSkeleton() {
  return (
    <div className="bg-paper">
      <div className="h-[34rem] animate-pulse bg-navy" />
      <div className="mx-auto grid max-w-[88rem] grid-cols-1 gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_30rem] lg:px-10">
        <div className="h-56 animate-pulse rounded-[2rem] bg-white" />
        <div className="h-[36rem] animate-pulse rounded-[2rem] bg-white" />
      </div>
    </div>
  );
}

export function RunnerMissing() {
  return (
    <div className="grid min-h-[80dvh] place-items-center bg-navy px-4 pt-[var(--header-h)] text-center text-white">
      <div className="max-w-md">
        <FlagBars className="mx-auto" />
        <h1 className="mt-5 font-race text-5xl">Runner not found</h1>
        <p className="mt-3 text-white/75">This link may have a typing mistake, or the page is not open any more. You can still give straight to NRIF&apos;s Endowment Fund.</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <ButtonLink href="/give" variant="flag" size="lg" icon={<HandHeart weight="fill" className="size-5" />}>
            Give to the fund
          </ButtonLink>
          <ButtonLink href="/" variant="glass" size="lg">
            Run for Independence
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
