"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { QRCodeSVG } from "qrcode.react";
import {
  WhatsappLogo,
  FacebookLogo,
  XLogo,
  ChatText,
  EnvelopeSimple,
  ShareNetwork,
  LinkSimple,
  Check,
  ImageSquare,
  PencilSimple,
  HandHeart,
  Eye,
  QrCode,
  CircleNotch,
  ArrowSquareOut,
  Trophy,
} from "@phosphor-icons/react";
import type { RunnerFundraiser } from "@/lib/server/fundraising";
import { api, ApiError } from "@/lib/client";
import { money } from "@/lib/format";
import { celebrate } from "@/lib/celebrate";
import { markOwn, recordShare, shareLinks, shareMessage, type Progress, type ShareChannel } from "@/lib/give-client";
import { PosterSheet } from "./Poster";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";

/*
 * Back my run, for the runner: after registering, every runner gets their own page to share. NRIF asks each runner to
 * share it with at least 10 people. This shows the link, a share row (WhatsApp first), the poster, the QR code, their
 * own words for the page, and how far they are toward 10 (people who opened the page, or share taps, whichever is more).
 */

type Data = { runners: RunnerFundraiser[]; open: boolean };

export function BackMyRun({ refCode, accessKey, className, compact }: { refCode: string | null; accessKey: string | null; className?: string; compact?: boolean }) {
  const q = refCode && accessKey ? `?ref=${encodeURIComponent(refCode)}&k=${encodeURIComponent(accessKey)}` : "";
  const [data, setData] = useState<Data | null>(null);
  const [pick, setPick] = useState(0);

  useEffect(() => {
    let live = true;
    api<Data>(`/api/entry/fundraisers${q}`)
      .then((d) => {
        if (!live) return;
        setData(d);
        markOwn(d.runners.map((r) => r.slug));
      })
      .catch(() => live && setData({ runners: [], open: false }));
    return () => {
      live = false;
    };
  }, [q]);

  if (!data) return <div className={cn("h-80 animate-pulse rounded-[2rem] bg-navy/90", className)} />;
  if (!data.open || !data.runners.length) return null;
  const r = data.runners[Math.min(pick, data.runners.length - 1)]!;

  return (
    <section className={cn("@container overflow-hidden rounded-[2rem] bg-navy text-white shadow-lift", className)} aria-labelledby="bmr-title">
      <div className="relative px-5 pb-6 pt-6 @md:px-8 @md:pt-8">
        <div aria-hidden className="absolute -right-24 -top-24 size-72 rounded-full bg-ember/30 blur-3xl" />
        <div aria-hidden className="absolute -bottom-32 -left-20 size-72 rounded-full bg-forest/30 blur-3xl" />
        <div className="relative">
          <p className="flex items-center gap-2 font-label text-white/65">
            <HandHeart weight="fill" className="size-4 text-ember" /> Back my run
          </p>
          <h2 id="bmr-title" className="mt-2 font-race text-[clamp(2.1rem,6vw,3.2rem)] leading-[0.95]">
            {data.runners.length > 1 ? "Share your pages with 10 people each" : "Now share your page with 10 people"}
          </h2>
          <p className="mt-3 max-w-xl text-white/75">
            NRIF asks every runner to share their page with at least 10 friends and family. They back your run with a gift to NRIF&apos;s Endowment Fund, and their names
            appear on your page.
          </p>
          {data.runners.length > 1 && (
            <div role="tablist" className="no-scrollbar -mx-1 mt-5 flex gap-2 overflow-x-auto px-1">
              {data.runners.map((x, i) => (
                <button
                  key={x.slug}
                  role="tab"
                  aria-selected={i === pick}
                  onClick={() => setPick(i)}
                  className={cn(
                    "flex h-11 shrink-0 items-center gap-2 rounded-full pl-1.5 pr-4 text-sm font-semibold transition-colors",
                    i === pick ? "bg-white text-navy" : "bg-white/10 text-white hover:bg-white/15",
                  )}
                >
                  <MiniRing p={x.progress} on={i === pick} />
                  {x.name.split(" ")[0]}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={r.slug} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.25 }}>
          <RunnerKit r={r} q={q} compact={compact} onChange={(c) => setData((d) => (d ? { ...d, runners: d.runners.map((x) => (x.slug === r.slug ? { ...x, ...c } : x)) } : d))} />
        </motion.div>
      </AnimatePresence>
    </section>
  );
}

function RunnerKit({ r, q, onChange, compact }: { r: RunnerFundraiser; q: string; onChange: (c: Partial<RunnerFundraiser>) => void; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [poster, setPoster] = useState(false);
  const [qr, setQr] = useState(false);
  const [edit, setEdit] = useState(false);
  const p = r.progress;
  const wasDone = useRef(p.done);
  const virtual = r.event.kind === "virtual";
  const text = shareMessage({ name: r.name, event: r.event.name, url: r.url, virtual }, "runner");
  const links = shareLinks(text, r.url, `Back my run: ${r.event.name}`);
  const first = r.name.split(" ")[0]!;

  async function tap(channel: ShareChannel) {
    const next = await recordShare(r.slug, channel);
    if (next) {
      onChange({ progress: next });
      if (next.done && !wasDone.current) {
        wasDone.current = true;
        celebrate();
        toast.success(`${first} has reached 10!`, { description: "Thank you. Keep going: every share helps." });
      }
    }
  }

  async function nativeShare() {
    if (!navigator.share) return copy();
    try {
      await navigator.share({ title: `Back ${first}'s run`, text, url: r.url });
      tap("native");
    } catch {}
  }
  function copy() {
    navigator.clipboard?.writeText(r.url).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
        tap("copy");
      },
      () => toast.error("Could not copy. Press and hold the link to copy it."),
    );
  }

  const nets = [
    { k: "whatsapp" as const, icon: WhatsappLogo, label: "WhatsApp", href: links.whatsapp, c: "bg-[#25D366] text-white" },
    { k: "facebook" as const, icon: FacebookLogo, label: "Facebook", href: links.facebook, c: "bg-[#1877F2] text-white" },
    { k: "x" as const, icon: XLogo, label: "X", href: links.x, c: "bg-black text-white" },
    { k: "sms" as const, icon: ChatText, label: "SMS", href: links.sms, c: "bg-white/12 text-white" },
    { k: "email" as const, icon: EnvelopeSimple, label: "Email", href: links.email, c: "bg-white/12 text-white" },
  ];

  return (
    <div className="relative grid grid-cols-1 gap-6 px-5 pb-7 @md:px-8 @md:pb-8 @2xl:grid-cols-[auto_1fr] @2xl:gap-8">
      <Ring p={p} />
      <div className="min-w-0">
        {/* Link */}
        <div className="flex items-center gap-2 rounded-2xl bg-white/[0.08] p-1.5 pl-4 ring-1 ring-white/12">
          <LinkSimple weight="bold" className="size-4 shrink-0 text-white/50" />
          <a href={r.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate font-mono text-sm text-white hover:underline">
            {r.url.replace(/^https?:\/\//, "")}
          </a>
          <button onClick={copy} className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-bold text-navy transition-transform active:scale-95">
            {copied ? <Check weight="bold" className="size-4 text-forest" /> : null}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>

        {/* Share row */}
        <div className="mt-3 grid grid-cols-5 gap-2">
          {nets.map((n) => (
            <a
              key={n.k}
              href={n.href}
              target={n.k === "sms" || n.k === "email" ? undefined : "_blank"}
              rel="noopener noreferrer"
              onClick={() => tap(n.k)}
              className={cn("flex min-w-0 flex-col items-center gap-1.5 rounded-2xl py-3 text-[0.6875rem] font-bold transition-transform hover:-translate-y-0.5 active:scale-95", n.c)}
            >
              <n.icon weight="fill" className="size-6" />
              <span className="max-w-full truncate px-1">{n.label}</span>
            </a>
          ))}
        </div>

        <div className="mt-2 grid grid-cols-3 gap-2">
          <button onClick={() => setPoster(true)} className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-ember text-sm font-bold text-white transition-transform active:scale-95">
            <ImageSquare weight="fill" className="size-5" /> Poster
          </button>
          <button onClick={nativeShare} className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-white/12 text-sm font-bold text-white transition-transform active:scale-95">
            <ShareNetwork weight="bold" className="size-5" /> More
          </button>
          <button onClick={() => setQr(true)} className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-white/12 text-sm font-bold text-white transition-transform active:scale-95">
            <QrCode weight="bold" className="size-5" /> QR
          </button>
        </div>

        {!compact && (
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-white/70">
            <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-white hover:underline">
              <ArrowSquareOut weight="bold" className="size-4" /> See {virtual ? "the" : "your"} page
            </a>
            <button onClick={() => setEdit(true)} className="inline-flex items-center gap-1.5 font-semibold text-white hover:underline">
              <PencilSimple weight="bold" className="size-4" /> {r.message ? "Edit your words" : "Add your own words"}
            </button>
          </div>
        )}

        {/* Private to the runner: who has backed them and the total. */}
        <div className="mt-5 grid grid-cols-3 gap-2 text-center">
          <Stat icon={<Eye weight="bold" className="size-4" />} n={String(p.visits)} l={p.visits === 1 ? "person opened it" : "people opened it"} />
          <Stat icon={<HandHeart weight="fill" className="size-4" />} n={String(p.supporters)} l={p.supporters === 1 ? "supporter" : "supporters"} />
          <Stat icon={<Trophy weight="fill" className="size-4" />} n={p.raised ? money(p.raised, "GMD") : "GMD 0"} l="raised, only you see this" small />
        </div>
      </div>

      <PosterSheet r={r} open={poster} onOpenChange={setPoster} onShared={() => tap("poster")} />
      <Sheet open={qr} onOpenChange={setQr} title={`${first}'s QR code`} description="Let people scan it from your phone to open your page.">
        <div className="flex flex-col items-center">
          <div className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-line">
            <QRCodeSVG value={r.url} size={240} level="M" fgColor="#0b1b3a" />
          </div>
          <p className="mt-4 font-mono text-sm text-navy">{r.url.replace(/^https?:\/\//, "")}</p>
          <Button className="mt-4" variant="line" onClick={() => (tap("qr"), setQr(false))}>
            Done
          </Button>
        </div>
      </Sheet>
      <MessageSheet r={r} q={q} open={edit} onOpenChange={setEdit} onSaved={(message) => onChange({ message })} />
    </div>
  );
}

function Stat({ icon, n, l, small }: { icon: React.ReactNode; n: string; l: string; small?: boolean }) {
  return (
    <div className="rounded-2xl bg-white/[0.06] px-2 py-3 ring-1 ring-white/10">
      <span className="mx-auto mb-1 grid size-7 place-items-center rounded-full bg-white/10 text-white/80">{icon}</span>
      <b className={cn("block font-bib tabular", small ? "text-lg" : "text-2xl")}>{n}</b>
      <span className="block text-[0.6875rem] leading-tight text-white/60">{l}</span>
    </div>
  );
}

/** The big ring: 10 segments that light up in the flag's colours. */
function Ring({ p }: { p: Progress }) {
  const n = Math.min(p.reached, p.goal);
  const segs = useMemo(() => Array.from({ length: p.goal }, (_, i) => i), [p.goal]);
  const R = 62;
  const C = 2 * Math.PI * R;
  const gap = 6;
  const seg = C / p.goal - gap;
  const colours = ["#D7141A", "#1F3C99", "#135F40"];
  return (
    <div className="mx-auto flex flex-col items-center @2xl:mx-0">
      <div className="relative size-44">
        <svg viewBox="0 0 160 160" className="size-full -rotate-90">
          {segs.map((i) => (
            <circle key={i} cx="80" cy="80" r={R} fill="none" stroke="rgb(255 255 255 / 0.12)" strokeWidth="14" strokeDasharray={`${seg} ${C - seg}`} strokeDashoffset={-i * (seg + gap)} />
          ))}
          {segs.map((i) => (
            <motion.circle
              key={`on${i}`}
              cx="80"
              cy="80"
              r={R}
              fill="none"
              stroke={colours[i % 3]}
              strokeWidth="14"
              strokeLinecap="butt"
              strokeDasharray={`${seg} ${C - seg}`}
              strokeDashoffset={-i * (seg + gap)}
              initial={{ opacity: 0 }}
              animate={{ opacity: i < n ? 1 : 0 }}
              transition={{ delay: 0.15 + i * 0.06, duration: 0.3 }}
            />
          ))}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <AnimatePresence mode="popLayout">
              <motion.b key={n} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -12, opacity: 0 }} className="block font-bib text-5xl tabular leading-none">
                {n}
              </motion.b>
            </AnimatePresence>
            <span className="mt-1 block text-xs font-semibold text-white/60">of {p.goal} people</span>
          </div>
        </div>
      </div>
      <p className={cn("mt-2 rounded-full px-3 py-1 text-xs font-bold", p.done ? "bg-forest text-white" : "bg-white/10 text-white/80")}>
        {p.done ? "Goal reached. Thank you!" : `${p.goal - n} more to go`}
      </p>
    </div>
  );
}

function MiniRing({ p, on }: { p: Progress; on: boolean }) {
  const n = Math.min(p.reached, p.goal);
  const R = 14;
  const C = 2 * Math.PI * R;
  return (
    <span className="relative grid size-8 place-items-center">
      <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
        <circle cx="18" cy="18" r={R} fill="none" stroke={on ? "rgb(11 27 58 / 0.12)" : "rgb(255 255 255 / 0.15)"} strokeWidth="4" />
        <circle cx="18" cy="18" r={R} fill="none" stroke={p.done ? "#135F40" : "#D7141A"} strokeWidth="4" strokeDasharray={`${(n / p.goal) * C} ${C}`} strokeLinecap="round" />
      </svg>
      <span className="text-[0.625rem] font-bold tabular">{n}</span>
    </span>
  );
}

function MessageSheet({ r, q, open, onOpenChange, onSaved }: { r: RunnerFundraiser; q: string; open: boolean; onOpenChange: (v: boolean) => void; onSaved: (m: string | null) => void }) {
  const [text, setText] = useState(r.message ?? "");
  const [busy, setBusy] = useState(false);
  const first = r.name.split(" ")[0]!;
  async function save() {
    setBusy(true);
    try {
      await api(`/api/entry/fundraisers${q}`, { method: "PATCH", json: { participantId: r.participantId, message: text } });
      onSaved(text.trim() || null);
      toast.success("Saved", { description: `Your words are on ${first}'s page now.` });
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Could not save. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Your words on the page" description="Why are you running? A line or two is plenty. Friends read it before they give.">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value.slice(0, 400))}
        rows={5}
        placeholder="I'm running for The Gambia's scientists and students. Back my run and every dalasi goes to NRIF's Endowment Fund."
        className="block w-full resize-none rounded-2xl border border-line bg-white px-4 py-3 text-[0.9375rem] text-navy outline-none focus:border-forest focus:shadow-[0_0_0_4px_rgb(19_95_64/0.12)]"
      />
      <div className="mt-2 flex items-center justify-between text-xs text-faint">
        <span>Shown publicly on the page</span>
        <span className="tabular">{text.length}/400</span>
      </div>
      <Button className="mt-4" block size="lg" onClick={save} disabled={busy} icon={busy ? <CircleNotch weight="bold" className="size-5 animate-spin" /> : <Check weight="bold" className="size-5" />}>
        Save
      </Button>
    </Sheet>
  );
}
