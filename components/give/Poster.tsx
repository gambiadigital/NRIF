"use client";

import { forwardRef, useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { toBlob } from "html-to-image";
import { toast } from "sonner";
import { CircleNotch, DownloadSimple, ShareNetwork } from "@phosphor-icons/react";
import { RUN } from "@/lib/data";
import { photoFor, recordShare } from "@/lib/give-client";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/*
 * The runner's poster: their name huge, the run, a QR code and the short link to their page. Drawn at full size
 * (1080 wide: 1350 high for a feed post, 1920 for a story or WhatsApp status) and saved as a PNG on the phone.
 */

export type PosterRunner = { slug: string; name: string; url: string; event: { name: string; distance: string; kind: string } };
type Format = "post" | "story";
const SIZE: Record<Format, { w: number; h: number; label: string }> = {
  post: { w: 1080, h: 1350, label: "Post 4:5" },
  story: { w: 1080, h: 1920, label: "Status 9:16" },
};

const PosterArt = forwardRef<HTMLDivElement, { r: PosterRunner; format: Format }>(function PosterArt({ r, format }, ref) {
  const { w, h } = SIZE[format];
  const story = format === "story";
  const first = r.name.split(" ")[0] ?? r.name;
  const virtual = r.event.kind === "virtual";
  const short = r.url.replace(/^https?:\/\//, "");
  const nameSize = first.length > 10 ? 150 : first.length > 7 ? 190 : 230;
  return (
    <div ref={ref} style={{ width: w, height: h }} className="relative overflow-hidden bg-navy font-sans text-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photoFor(r.slug, virtual)} alt="" className="absolute inset-0 size-full object-cover" crossOrigin="anonymous" />
      <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(11,27,58,0.92) 0%, rgba(11,27,58,0.45) 38%, rgba(11,27,58,0.55) 60%, rgba(11,27,58,0.98) 86%)" }} />
      {/* The logo's three swooshes, big, across the corner. */}
      <svg viewBox="0 0 600 320" fill="none" className="absolute -right-40 opacity-90" style={{ top: story ? 470 : 250, width: 760 }} aria-hidden>
        <path d="M590 8C380 30 120 110 40 210c-38 48 4 92 120 98" stroke="#D7141A" strokeWidth="16" strokeLinecap="round" />
        <path d="M590 40C400 62 170 130 92 218c-34 40 0 76 92 82" stroke="#1F3C99" strokeWidth="16" strokeLinecap="round" />
        <path d="M590 72C420 94 220 152 146 226c-28 30-2 58 64 64" stroke="#135F40" strokeWidth="16" strokeLinecap="round" />
      </svg>

      <div className="absolute inset-0 flex flex-col" style={{ padding: story ? "120px 84px 110px" : "76px 80px 72px" }}>
        <div className="flex items-center justify-between">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/run4independence-reverse.png" alt="" style={{ height: story ? 104 : 92 }} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/nrif-horizontal-white.svg" alt="" style={{ height: story ? 64 : 56 }} />
        </div>

        <div style={{ marginTop: story ? 220 : 110 }}>
          <div className="inline-flex items-center rounded-full bg-ember font-bold uppercase" style={{ fontSize: 34, letterSpacing: 4, padding: "14px 30px" }}>
            Back my run
          </div>
          <p className="font-race" style={{ fontSize: nameSize, lineHeight: 0.86, marginTop: 34 }}>
            {first}
          </p>
          <p className="font-race" style={{ fontSize: 92, lineHeight: 0.92, marginTop: 10 }}>
            is running for
            <br />
            The Gambia
          </p>
          <div className="flex" style={{ gap: 14, marginTop: 34 }}>
            {["#D7141A", "#1F3C99", "#135F40"].map((c) => (
              <span key={c} style={{ width: 120, height: 18, background: c, transform: "skewX(-24deg)" }} />
            ))}
          </div>
          <p style={{ fontSize: 40, marginTop: 34, color: "rgba(255,255,255,0.9)", fontWeight: 600 }}>
            {r.event.name} · {virtual ? `${RUN.virtualWindow} 2027` : RUN.dateShort}
          </p>
          <p style={{ fontSize: 34, marginTop: 8, color: "rgba(255,255,255,0.75)" }}>{virtual ? "Wherever I am in the world" : `${RUN.venue}, ${RUN.venueArea}`}</p>
        </div>

        <div className="mt-auto flex items-end" style={{ gap: 40 }}>
          <div className="shrink-0 rounded-[28px] bg-white" style={{ padding: 22 }}>
            <QRCodeSVG value={r.url} size={story ? 250 : 220} level="M" fgColor="#0b1b3a" />
          </div>
          <div className="min-w-0">
            <p style={{ fontSize: 46, fontWeight: 800, lineHeight: 1.05 }}>Scan to back my run</p>
            <p style={{ fontSize: 30, marginTop: 12, color: "rgba(255,255,255,0.8)", lineHeight: 1.3 }}>Every dalasi goes to NRIF&apos;s Endowment Fund for research and innovation.</p>
            <p className="font-mono" style={{ fontSize: 28, marginTop: 18, color: "#fff", fontWeight: 700, wordBreak: "break-all" }}>
              {short}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
});

async function render(node: HTMLElement) {
  // A first pass loads the pictures into the copy; the second is the one kept (a known html-to-image quirk on Safari).
  await toBlob(node, { cacheBust: false, pixelRatio: 1 }).catch(() => null);
  const blob = await toBlob(node, { cacheBust: false, pixelRatio: 1 });
  if (!blob) throw new Error("no image");
  return blob;
}

export function PosterSheet({ r, open, onOpenChange, onShared }: { r: PosterRunner; open: boolean; onOpenChange: (v: boolean) => void; onShared?: () => void }) {
  const [format, setFormat] = useState<Format>("post");
  const [busy, setBusy] = useState<"save" | "share" | null>(null);
  const art = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.3);
  const { w, h } = SIZE[format];

  useEffect(() => {
    if (!open) return;
    const el = box.current;
    if (!el) return;
    const fit = () => setScale(Math.min(el.clientWidth / w, 460 / h));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, w, h]);

  const first = r.name.split(" ")[0] ?? "my";
  const file = `back-${first.toLowerCase().replace(/[^a-z0-9]+/g, "-")}s-run-${format}.png`;

  async function save() {
    if (!art.current) return;
    setBusy("save");
    try {
      const blob = await render(art.current);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      recordShare(r.slug, "poster");
      toast.success("Poster saved", { description: "Post it on your status, or send it to your groups." });
    } catch {
      toast.error("Could not make the poster on this device. Try the share buttons instead.");
    } finally {
      setBusy(null);
    }
  }

  async function share() {
    if (!art.current) return;
    setBusy("share");
    try {
      const blob = await render(art.current);
      const f = new File([blob], file, { type: "image/png" });
      const data: ShareData = { files: [f], text: `Back my run! ${r.url}` };
      if (navigator.canShare?.(data)) {
        await navigator.share(data);
        recordShare(r.slug, "poster");
        onShared?.();
      } else {
        await save();
      }
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") toast.error("Could not share the poster. Save it instead.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Your poster" description="Save it and post it on your WhatsApp status, Instagram or Facebook. The QR code opens your page.">
      <div role="radiogroup" aria-label="Poster size" className="mb-4 flex rounded-full bg-sand p-1 text-sm font-semibold">
        {(Object.keys(SIZE) as Format[]).map((k) => (
          <button
            key={k}
            role="radio"
            aria-checked={format === k}
            onClick={() => setFormat(k)}
            className={cn("h-9 flex-1 rounded-full transition-colors", format === k ? "bg-white text-navy shadow-card" : "text-muted")}
          >
            {SIZE[k].label}
          </button>
        ))}
      </div>
      <div ref={box} className="flex justify-center">
        <div className="overflow-hidden rounded-2xl shadow-lift" style={{ width: w * scale, height: h * scale }}>
          <div style={{ transform: `scale(${scale})`, transformOrigin: "top left", width: w, height: h }}>
            <PosterArt ref={art} r={r} format={format} />
          </div>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button variant="line" size="lg" icon={busy === "save" ? <CircleNotch weight="bold" className="size-5 animate-spin" /> : <DownloadSimple weight="bold" className="size-5" />} onClick={save} disabled={!!busy}>
          Save
        </Button>
        <Button variant="flag" size="lg" icon={busy === "share" ? <CircleNotch weight="bold" className="size-5 animate-spin" /> : <ShareNetwork weight="bold" className="size-5" />} onClick={share} disabled={!!busy}>
          Share
        </Button>
      </div>
    </Sheet>
  );
}
