"use client";

import { useMemo, useState } from "react";
import { ArrowsClockwise, ArrowSquareOut, EnvelopeSimple, HandHeart, Megaphone, PaperPlaneTilt, Trophy, UsersThree, CurrencyCircleDollar } from "@phosphor-icons/react";
import { toast } from "sonner";
import { AdminTitle, Empty, Panel, SearchBox, Tabs } from "@/components/admin/Shell";
import { Badge } from "@/components/ui/fields";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { api } from "@/lib/client";
import { PayMark } from "@/components/register/PayMethods";
import { PAYMENT_METHODS, type PaymentMethodId } from "@/lib/data";
import { money } from "@/lib/format";
import { useAdmin, useNow, ago, gmd, when } from "@/lib/admin-client";
import { cn } from "@/lib/cn";

type Gift = {
  id: string;
  reference: string;
  status: "open" | "paid" | "cancelled";
  amount: number;
  quoted_amount: number | null;
  quoted_currency: string | null;
  method: string;
  payer_from: string | null;
  donor_name: string | null;
  donor_email: string | null;
  message: string | null;
  anonymous: boolean;
  created_at: string;
  paid_at: string | null;
  slug: string | null;
  runner: string | null;
  booking_reference: string | null;
};
type Data = {
  gifts: Gift[];
  totals: { raised: number; gifts: number; open: number; givers_today: number; via_runners: number; to_fund: number };
  top: { slug: string; runner: string; booking_reference: string; gifts: number; raised: number }[];
  sharing: { pages: number; reached: number; started: number };
  goal: number;
};
type Tab = "paid" | "open" | "cancelled" | "all";

const STATUS: Record<Gift["status"], { label: string; tone: "forest" | "cobalt" | "neutral" }> = {
  paid: { label: "Paid", tone: "forest" },
  open: { label: "Not paid yet", tone: "cobalt" },
  cancelled: { label: "Not paid", tone: "neutral" },
};

/** Back my run: gifts to NRIF's Endowment Fund through runners' pages, all confirmed by Modem Pay. */
export default function Donations() {
  const { data, loading, reload } = useAdmin<Data>("/api/admin/donations");
  const now = useNow();
  const [tab, setTab] = useState<Tab>("paid");
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const t = query.trim().toLowerCase();
    return (data?.gifts ?? []).filter(
      (g) =>
        (tab === "all" || g.status === tab) &&
        (!t || [g.reference, g.donor_name, g.donor_email, g.runner, g.booking_reference, g.payer_from, g.message].some((x) => x?.toLowerCase().includes(t))),
    );
  }, [data, tab, query]);

  const t = data?.totals;
  const s = data?.sharing;
  const count = (k: Gift["status"]) => data?.gifts.filter((g) => g.status === k).length ?? 0;

  return (
    <div className="mx-auto max-w-7xl">
      <AdminTitle
        title="Gifts"
        sub="Back my run: friends and family give to NRIF's Endowment Fund through a runner's page, or straight to the fund. Every gift is paid online (card, Wave or Yonna) and confirms itself; nothing here needs confirming by hand. Amounts are shown only here and to the giver."
        actions={
          <Button variant="line" icon={<ArrowsClockwise weight="bold" className={cn("size-4", loading && "animate-spin")} />} onClick={() => reload()}>
            Refresh
          </Button>
        }
      />

      <div className="@container mb-6">
        <div className="grid grid-cols-1 gap-3 @xl:grid-cols-2 @4xl:grid-cols-4">
          <Kpi icon={CurrencyCircleDollar} tone="text-ember bg-ember-50" label="Raised in gifts" value={gmd(t?.raised ?? 0)} sub={`${gmd(t?.via_runners ?? 0)} through runners · ${gmd(t?.to_fund ?? 0)} straight to the fund`} />
          <Kpi icon={HandHeart} tone="text-forest bg-forest-50" label="Gifts" value={String(t?.gifts ?? 0)} sub={`${t?.givers_today ?? 0} in the last day · ${t?.open ?? 0} not paid yet`} />
          <Kpi icon={Megaphone} tone="text-cobalt bg-cobalt-50" label={`Runners at ${data?.goal ?? 10} people`} value={`${s?.reached ?? 0}`} sub={`of ${s?.pages ?? 0} runner pages · ${s?.started ?? 0} have started sharing`} />
          <Kpi icon={UsersThree} tone="text-navy bg-sand" label="Average gift" value={t?.gifts ? gmd((t.raised ?? 0) / t.gifts) : "GMD 0"} sub="Paid gifts only" />
        </div>
      </div>

      <div className="@container">
      <div className="grid grid-cols-1 gap-4 @5xl:grid-cols-[1fr_22rem]">
        <div className="min-w-0">
          <div className="mb-3 flex flex-col gap-3 @2xl:flex-row @2xl:items-center">
            <Tabs
              value={tab}
              onChange={setTab}
              tabs={[
                { v: "paid", l: "Paid", n: count("paid") },
                { v: "open", l: "Not paid yet", n: count("open") },
                { v: "cancelled", l: "Not paid", n: count("cancelled") },
                { v: "all", l: "All", n: data?.gifts.length ?? 0 },
              ]}
            />
            <SearchBox value={query} onChange={setQuery} placeholder="Name, email, runner, GIFT-…" className="@2xl:ml-auto @2xl:w-72" />
          </div>
          {!data ? (
            <div className="h-64 animate-pulse rounded-[1.25rem] bg-white" />
          ) : rows.length === 0 ? (
            <Empty>{query ? "No gifts match that search." : tab === "paid" ? "No gifts yet. They appear here the moment the payment goes through." : "Nothing here."}</Empty>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-[1.25rem] border border-line bg-white">
              {rows.map((g) => (
                <li key={g.id} className="grid grid-cols-[auto_1fr_auto] items-start gap-3 px-4 py-3.5 sm:px-5">
                  <PayMark id={g.method} className="mt-0.5 h-8 w-11 rounded-lg" />
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-baseline gap-x-2">
                      <b className="text-navy">{g.anonymous ? `${g.donor_name ?? "Someone"} (anonymous)` : (g.donor_name ?? "No name")}</b>
                      <span className="text-sm text-muted">
                        {g.runner ? (
                          <>
                            backing{" "}
                            <a href={`/give/${g.slug}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-forest hover:underline">
                              {g.runner}
                            </a>{" "}
                            <span className="font-mono text-xs">{g.booking_reference}</span>
                          </>
                        ) : (
                          "straight to the fund"
                        )}
                      </span>
                    </p>
                    {g.message && <p className="mt-0.5 text-sm text-navy/80">“{g.message}”</p>}
                    <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted">
                      <span className="font-mono font-semibold text-navy">{g.reference}</span>
                      <span>{PAYMENT_METHODS[g.method as PaymentMethodId]?.name ?? g.method}</span>
                      {g.payer_from && <span className="font-mono">{g.payer_from}</span>}
                      {g.donor_email && <span>{g.donor_email}</span>}
                      <span title={when(g.paid_at ?? g.created_at)}>{ago(g.paid_at ?? g.created_at, now)}</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-navy tabular">{gmd(g.amount)}</p>
                    {g.quoted_amount && g.quoted_currency && <p className="text-xs text-muted tabular">{money(g.quoted_amount, g.quoted_currency as never, { decimals: g.quoted_amount % 1 !== 0 })}</p>}
                    <Badge tone={STATUS[g.status].tone} className="mt-1">
                      {STATUS[g.status].label}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-4">
          <EarlierRunners />
          <Panel title="Top runners" aside={<Trophy weight="fill" className="size-5 text-ember" />}>
            {data?.top.length ? (
              <ol className="space-y-2.5">
                {data.top.map((r, i) => (
                  <li key={r.slug} className="flex items-center gap-3">
                    <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold", i === 0 ? "bg-ember text-white" : i < 3 ? "bg-navy text-white" : "bg-sand text-navy")}>{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <a href={`/give/${r.slug}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 truncate font-semibold text-navy hover:underline">
                        {r.runner} <ArrowSquareOut className="size-3.5 shrink-0 text-faint" />
                      </a>
                      <span className="text-xs text-muted">
                        {r.gifts} {r.gifts === 1 ? "gift" : "gifts"} · <span className="font-mono">{r.booking_reference}</span>
                      </span>
                    </span>
                    <b className="shrink-0 text-sm text-navy tabular">{gmd(r.raised)}</b>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted">Runners appear here once their first gift lands.</p>
            )}
          </Panel>
          <Panel title="How it works">
            <ul className="space-y-2 text-sm text-muted">
              <li>Every paid runner gets a page, /give/their-name, with a poster and a QR code.</li>
              <li>NRIF asks each runner to share it with 10 people. A runner&apos;s count is whichever is higher: people who opened the page, or share taps.</li>
              <li>Runners confirmed since 18 December who have not reached 10 get one reminder email two days after they are confirmed.</li>
              <li>Runners confirmed before then can be sent one email about their page, from &ldquo;Earlier runners&rdquo; above. It goes once per address.</li>
              <li>Gifts are paid online by card, Wave or Yonna and confirm themselves. The giver gets a receipt, the runner gets the news without the amount.</li>
            </ul>
          </Panel>
        </div>
      </div>
      </div>
    </div>
  );
}

function Kpi({ icon: Icon, tone, label, value, sub }: { icon: typeof HandHeart; tone: string; label: string; value: string; sub: string }) {
  return (
    <div className="flex items-start gap-3 rounded-[1.25rem] border border-line bg-white p-4">
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", tone)}>
        <Icon weight="fill" className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm text-muted">{label}</span>
        <b className="block font-bib text-3xl text-navy tabular">{value}</b>
        <span className="block text-xs text-muted">{sub}</span>
      </span>
    </div>
  );
}

type Intro = {
  addresses: number;
  bookings: number;
  runners: number;
  recipients: { to: string; references: string[]; runners: number }[];
  samples: { to: string; subject: string; text: string; html: string; runners: number }[];
};

/**
 * Runners confirmed before Back my run went live never had an email about their page. NRIF previews that one email
 * here and sends it when ready: once per address, ever. Nothing goes out until Send is pressed and confirmed.
 */
function EarlierRunners() {
  const { data, loading, reload } = useAdmin<Intro>("/api/admin/donations/intro");
  const [preview, setPreview] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [sample, setSample] = useState(0);
  const [sending, setSending] = useState(false);
  const n = data?.addresses ?? 0;
  const shown = data?.samples[sample] ?? data?.samples[0];

  async function send() {
    setSending(true);
    try {
      const r = await api<{ queued: number }>("/api/admin/donations/intro", { method: "POST" });
      toast.success(r.queued ? `Sending to ${r.queued} ${r.queued === 1 ? "address" : "addresses"}` : "Nobody left to send it to", { description: r.queued ? "They go out over the next minute. Admin → Messages shows each one." : undefined });
      setConfirm(false);
      setPreview(false);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <Panel title="Earlier runners" aside={<EnvelopeSimple weight="fill" className="size-5 text-cobalt" />}>
      {loading && !data ? (
        <div className="h-16 animate-pulse rounded-xl bg-sand" />
      ) : n ? (
        <>
          <p className="text-sm text-muted">
            <b className="text-navy">{n} {n === 1 ? "person" : "people"}</b> ({data!.runners} {data!.runners === 1 ? "runner" : "runners"}) registered before Back my run began and have not had an email about their page yet.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="line" size="sm" onClick={() => setPreview(true)}>
              Preview the email
            </Button>
            <Button size="sm" icon={<PaperPlaneTilt weight="fill" className="size-4" />} onClick={() => setConfirm(true)}>
              Send to {n}
            </Button>
          </div>
        </>
      ) : (
        <p className="text-sm text-muted">Every runner registered before Back my run has had the email about their page.</p>
      )}

      <Sheet
        open={preview}
        onOpenChange={setPreview}
        wide
        title="The email to earlier runners"
        description={shown ? <>Subject: <b className="text-navy">{shown.subject}</b>. Links to pages that do not exist yet are made when it is sent.</> : undefined}
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">Goes to {n} {n === 1 ? "address" : "addresses"}, once each.</p>
            <Button size="sm" icon={<PaperPlaneTilt weight="fill" className="size-4" />} onClick={() => setConfirm(true)} disabled={!n}>
              Send to {n}
            </Button>
          </div>
        }
      >
        {data && data.samples.length > 1 && (
          <div className="mb-3">
            <Tabs value={String(sample)} onChange={(v) => setSample(Number(v))} tabs={data.samples.map((x, i) => ({ v: String(i), l: x.runners > 1 ? `Booking with ${x.runners} runners` : "One runner" }))} />
          </div>
        )}
        {shown && <iframe title="Email preview" srcDoc={shown.html} className="h-[60dvh] w-full rounded-xl border border-line bg-page" />}
        {data && (
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer font-semibold text-navy">Who gets it ({n})</summary>
            <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto text-muted">
              {data.recipients.map((r) => (
                <li key={r.to} className="flex justify-between gap-3">
                  <span className="truncate">{r.to}</span>
                  <span className="shrink-0 font-mono text-xs">{r.references.join(", ")}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </Sheet>

      <Sheet
        open={confirm}
        onOpenChange={(v) => !sending && setConfirm(v)}
        title={`Send to ${n} ${n === 1 ? "person" : "people"}?`}
        description="Each address gets this email once, ever. It cannot be called back once it has gone."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setConfirm(false)} disabled={sending}>
              Not now
            </Button>
            <Button size="sm" icon={<PaperPlaneTilt weight="fill" className="size-4" />} onClick={send} disabled={sending || !n}>
              {sending ? "Sending…" : `Yes, send to ${n}`}
            </Button>
          </div>
        }
      >
        <p className="text-sm text-muted">
          They are told their run now has a page, asked to share it with at least 10 people, and pointed to their share kit. Their bookings then skip the automatic reminder, so nobody hears it twice.
        </p>
      </Sheet>
    </Panel>
  );
}
