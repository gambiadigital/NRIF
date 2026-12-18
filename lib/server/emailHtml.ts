import "server-only";
import { RUN } from "@/lib/data";

/*
 * The designed HTML email. Every email has the same frame: the NRIF and Run4Independence logos (always together), the
 * flag stripe, a photo, a headline, the template's own words (staff edit those in Admin → Messages), then a panel built
 * from the booking itself: the reference and amount to pay, the bib "tickets" with race-day details, or the virtual
 * e-bib and run window. A big button opens the booking, and NRIF's footer closes it.
 *
 * Gifts (Back my run, 2026-12-18) use the same frame through giftEmailHtml: a receipt for the giver, a "someone backed
 * you" note for the runner (never the amount), and the share nudge with the runner's progress towards 10 people.
 *
 * Email clients are not browsers: Gmail and Outlook need tables, inline styles and PNG/JPEG images at absolute URLs.
 * Images live in public/email (made from the brand files with sharp). Fonts fall back to Arial/Helvetica everywhere.
 */

/** give: the runner's own page (Back my run), full https link. Only runners in paid bookings have one. */
export type EmailPerson = { name: string; bib: string | null; event: string; kind: string; start: string; give?: string };
export type EmailData = {
  templateId: string;
  /** The template's words, already filled in. Blank lines start new paragraphs. */
  text: string;
  vars: Record<string, string>;
  people: EmailPerson[];
  /** Full https link to the booking. */
  link: string;
  site: string;
  contact: { email?: string; phone?: string; whatsapp?: string };
};

const C = {
  navy: "#0b1b3a",
  forest: "#135f40",
  forest50: "#ebf5ef",
  forest100: "#d7ebe0",
  ember: "#d7141a",
  royal: "#1f3c99",
  paper: "#f6f4ef",
  page: "#f3f2ee",
  line: "#e2ddd2",
  lineStrong: "#cfc8b9",
  muted: "#5d6577",
  faint: "#8b91a0",
  white: "#ffffff",
};
const SANS = "'Helvetica Neue', Helvetica, Arial, sans-serif";
const HEAVY = "'Arial Black', 'Helvetica Neue', Arial, sans-serif";
const MONO = "'Courier New', Courier, monospace";

/** The ask on every runner's page, word for word wherever it appears. */
export const SHARE_ASK = "Share it with at least 10 people: friends and family give to NRIF's Endowment Fund through you.";

type Kind = "payment" | "received" | "bibs" | "virtual" | "plain";
/** give: the email carries the "Back my run" block (each runner's page and the ask to share it). */
const DESIGN: Record<string, { kind: Kind; headline: string; button: string; hero: string; give?: boolean }> = {
  received: { kind: "received", headline: "We're checking your payment, {first}", button: "Open my booking", hero: "hero-held" },
  pending: { kind: "payment", headline: "Your place is held, {first}", button: "See how to pay", hero: "hero-held" },
  reminder3: { kind: "payment", headline: "Your place is still held", button: "Pay now", hero: "hero-held" },
  confirm: { kind: "bibs", headline: "You're in, {first}!", button: "Open my booking", hero: "hero-in", give: true },
  "confirm-virtual": { kind: "virtual", headline: "You're in, {first}!", button: "Open my booking", hero: "hero-virtual", give: true },
  "race-7": { kind: "bibs", headline: "7 days to go", button: "See the race-day plan", hero: "hero-raceday" },
  "race-1": { kind: "bibs", headline: "See you tomorrow, {first}", button: "Open my booking", hero: "hero-raceday" },
  "virtual-open": { kind: "virtual", headline: "Your run window is open", button: "Upload my run", hero: "hero-virtual" },
};

/** Whether a template's email carries the "Back my run" block (the plain-text version adds the same lines). */
export const carriesGive = (templateId: string) => !!DESIGN[templateId]?.give;

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fill = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (m, k: string) => v[k] ?? m);
const bare = (u: string) => u.replace(/^https?:\/\//, "");

/** Paragraphs from plain text: links become links, nothing else is added. */
function paragraphs(text: string) {
  return esc(text.trim())
    .split(/\n{2,}/)
    .map((p) =>
      p
        .replace(/\n/g, "<br>")
        // A reference or an amount never breaks across lines, and the reference stands out.
        .replace(/\b(?:RFI-[A-Z0-9]{4}|GIFT-[A-Z0-9]{5})\b/g, (r) => `<b style="white-space:nowrap;font-family:${MONO};letter-spacing:1px">${r}</b>`)
        .replace(/\b(?:GMD|GBP|USD|EUR|SEK) [\d,.]+|[£$€][\d,.]+/g, (m) => `<span style="white-space:nowrap">${m}</span>`)
        .replace(/\b(https?:\/\/[^\s<]+|run4independence\.nrif\.gm\/[^\s<]*)/g, (u) => `<a href="${u.startsWith("http") ? u : `https://${u}`}" style="color:${C.forest};font-weight:bold;text-decoration:underline">${bare(u)}</a>`),
    )
    .map((p) => `<p style="margin:0 0 16px;font-family:${SANS};font-size:16px;line-height:1.6;color:${C.navy}">${p}</p>`)
    .join("");
}

const label = (t: string, color: string = C.muted) =>
  `<p style="margin:0 0 6px;font-family:${SANS};font-size:11px;line-height:1.2;letter-spacing:1.6px;text-transform:uppercase;font-weight:bold;color:${color}">${esc(t)}</p>`;

/** Two to four label/value pairs in a grid of two columns. */
function facts(rows: [string, string][]) {
  const cells = rows.map(
    ([k, v], i) => `<td class="stack${i === 1 ? " sep" : ""}" width="50%" valign="top" style="padding:14px 16px;${i > 1 ? `border-top:1px solid ${C.line}` : ""}">${label(k)}<p style="margin:0;font-family:${SANS};font-size:16px;line-height:1.35;font-weight:bold;color:${C.navy}">${esc(v)}</p></td>`,
  );
  let out = "";
  for (let i = 0; i < cells.length; i += 2) out += `<tr>${cells[i]}${cells[i + 1] ?? `<td class="stack" width="50%"></td>`}</tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:${C.white};border:1px solid ${C.line};border-radius:14px">${out}</table>`;
}

function paymentPanel(v: Record<string, string>) {
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.paper};border:1px solid ${C.line};border-radius:16px">
  <tr><td style="padding:22px 24px 20px">
    ${label("Your reference")}
    <p style="margin:0;font-family:${MONO};font-size:34px;line-height:1.1;font-weight:bold;letter-spacing:3px;color:${C.navy}">${esc(v.ref ?? "")}</p>
    <p style="margin:8px 0 0;font-family:${SANS};font-size:14px;line-height:1.5;color:${C.muted}">Paying by bank transfer or Remitly/ACE? Quote it with your payment so NRIF can match the money to your booking.</p>
  </td></tr>
  <tr><td style="padding:0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      <td class="stack" width="50%" valign="top" style="padding:16px 24px;border-top:1px solid ${C.line}">${label("Amount to pay")}<p style="margin:0;font-family:${HEAVY};font-size:22px;line-height:1.2;color:${C.forest}">${esc(v.amount ?? "")}</p></td>
      <td class="stack" width="50%" valign="top" style="padding:16px 24px;border-top:1px solid ${C.line}">${label("Place held until")}<p style="margin:0;font-family:${SANS};font-size:17px;line-height:1.3;font-weight:bold;color:${C.navy}">${esc(v.hold ?? "")}</p></td>
    </tr></table>
  </td></tr>
</table>
<p style="margin:14px 0 0;font-family:${SANS};font-size:14px;line-height:1.55;color:${C.muted}">Pay by card or mobile money (Wave, AfriMoney, QMoney, APS, MyNafa or Yonna) and your place is confirmed at once, with your bib number by email. Ecobank and Remitly/ACE payments are checked by NRIF's team, usually within a working day. Your booking page shows each way, step by step.</p>`;
}

/** Registered after paying: our reference to keep, what they paid, and the reference they gave for the payment. */
function receivedPanel(v: Record<string, string>) {
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.paper};border:1px solid ${C.line};border-radius:16px">
  <tr><td style="padding:22px 24px 20px">
    ${label("Your booking reference")}
    <p style="margin:0;font-family:${MONO};font-size:34px;line-height:1.1;font-weight:bold;letter-spacing:3px;color:${C.navy}">${esc(v.ref ?? "")}</p>
    <p style="margin:8px 0 0;font-family:${SANS};font-size:14px;line-height:1.5;color:${C.muted}">Keep it: it is how NRIF finds your booking.</p>
  </td></tr>
  <tr><td style="padding:0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      <td class="stack" width="50%" valign="top" style="padding:16px 24px;border-top:1px solid ${C.line}">${label("You paid")}<p style="margin:0;font-family:${HEAVY};font-size:22px;line-height:1.2;color:${C.forest}">${esc(v.amount ?? "")}</p><p style="margin:4px 0 0;font-family:${SANS};font-size:13px;color:${C.muted}">by ${esc(v.method ?? "")}</p></td>
      <td class="stack" width="50%" valign="top" style="padding:16px 24px;border-top:1px solid ${C.line}">${label("Your payment reference")}<p style="margin:0;font-family:${MONO};font-size:17px;line-height:1.3;font-weight:bold;color:${C.navy};word-break:break-all">${esc(v.payref || "—")}</p></td>
    </tr></table>
  </td></tr>
</table>
<p style="margin:14px 0 0;font-family:${SANS};font-size:14px;line-height:1.55;color:${C.muted}">Gave the wrong payment reference? Reply to this email with the right one and NRIF will sort it out.</p>`;
}

/** One "ticket" per runner: the bib number on navy, the name and event beside it. */
function tickets(people: EmailPerson[], virtual: boolean) {
  return people
    .map(
      (p) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 10px;border:1px solid ${C.line};border-radius:14px;border-collapse:separate;background:${C.white}">
  <tr>
    <td class="bibcell" width="132" align="center" valign="middle" style="background:${C.navy};border-radius:13px 0 0 13px;padding:16px 8px">
      ${label(virtual ? "E-bib" : "Bib", "#9fb0d0")}
      <p class="bibnum" style="margin:0;font-family:${HEAVY};font-size:32px;line-height:1;color:${C.white};letter-spacing:1px">${esc(p.bib ?? "····")}</p>
    </td>
    <td valign="middle" style="padding:14px 18px">
      <p style="margin:0 0 4px;font-family:${SANS};font-size:17px;line-height:1.3;font-weight:bold;color:${C.navy}">${esc(p.name)}</p>
      <p style="margin:0;font-family:${SANS};font-size:14px;line-height:1.4;color:${C.muted}">${esc(p.event)}${!virtual && p.start ? ` · starts ${esc(p.start)}` : ""}</p>
    </td>
  </tr>
</table>`,
    )
    .join("");
}

function panel(kind: Kind, d: EmailData) {
  if (kind === "payment") return paymentPanel(d.vars);
  if (kind === "received") return receivedPanel(d.vars);
  if (kind === "bibs") {
    const people = d.people.filter((p) => p.kind !== "virtual");
    const starts = [...new Set(people.map((p) => p.start).filter((t) => /^\d/.test(t)))].join(" and ") || RUN.start;
    return `${tickets(people.length ? people : d.people, false)}<div style="height:6px"></div>${facts([
      ["Race day", RUN.dateLong],
      ["Gates open", RUN.gatesOpen],
      ["Start", starts],
      ["Where", `${RUN.venue}, ${RUN.venueArea}`],
    ])}`;
  }
  if (kind === "virtual") {
    const people = d.people.filter((p) => p.kind === "virtual");
    return `${tickets(people.length ? people : d.people, true)}<div style="height:6px"></div>${facts([
      ["Run window", RUN.virtualWindow],
      ["Upload by", RUN.virtualUploadBy],
      ["Distance", "5 or 10 km"],
      ["Where", "Anywhere you like"],
    ])}`;
  }
  return "";
}

/** Ten dots, the first `filled` in forest: the "share with 10 people" goal. Outlook shows them square, which is fine. */
function dots(filled: number, goal = 10, size = 18) {
  const cells = Array.from({ length: goal }, (_, i) => {
    const on = i < filled;
    return `<td width="${size + 6}" style="padding:0 6px 0 0"><div style="width:${size}px;height:${size}px;border-radius:50%;background:${on ? C.forest : C.white};border:2px solid ${on ? C.forest : C.lineStrong};box-sizing:border-box;font-size:0;line-height:0">&nbsp;</div></td>`;
  }).join("");
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" aria-label="${Math.min(filled, goal)} of ${goal}"><tr>${cells}</tr></table>`;
}

/** A small outlined pill link, for each runner's page. */
function pill(text: string, href: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="border:1.5px solid ${C.forest};border-radius:999px;background:${C.white}">
  <a href="${esc(href)}" target="_blank" style="display:inline-block;padding:9px 16px;font-family:${SANS};font-size:14px;font-weight:bold;line-height:1;color:${C.forest};text-decoration:none;border-radius:999px">${esc(text)} &rarr;</a>
</td></tr></table>`;
}

/**
 * "Back my run", after the bibs in the confirmation emails: each runner's own page and the ask to share it with at least
 * 10 people. Built from the booking (people[].give), so staff never have to keep a link in the template's words.
 */
function giveBlock(people: EmailPerson[]) {
  const runners = people.filter((p) => p.give);
  if (!runners.length) return "";
  const many = runners.length > 1;
  const rows = runners
    .map(
      (p) => `
  <tr><td style="padding:14px 0 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.white};border:1px solid ${C.forest100};border-radius:14px;border-collapse:separate">
      <tr><td style="padding:14px 16px">
        ${many ? `<p style="margin:0 0 2px;font-family:${SANS};font-size:16px;line-height:1.3;font-weight:bold;color:${C.navy}">${esc(p.name)}</p>` : label("Your page", C.forest)}
        <p style="margin:0 0 12px;font-family:${SANS};font-size:15px;line-height:1.4;word-break:break-all"><a href="${esc(p.give!)}" target="_blank" style="color:${C.forest};font-weight:bold;text-decoration:underline">${esc(bare(p.give!))}</a></p>
        ${pill(many ? `Open ${p.name.split(/\s+/)[0]}'s page` : "Open my page", p.give!)}
      </td></tr>
    </table>
  </td></tr>`,
    )
    .join("");
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.forest50}" style="background:${C.forest50};border:1px solid ${C.forest100};border-radius:16px;border-collapse:separate">
  <tr><td style="padding:22px 24px 22px">
    ${label("Back my run", C.ember)}
    <p style="margin:0 0 8px;font-family:${HEAVY};font-size:21px;line-height:1.2;color:${C.navy}">${many ? "Every runner here has a page of their own" : "You have a page of your own"}</p>
    <p style="margin:0 0 14px;font-family:${SANS};font-size:15px;line-height:1.55;color:${C.navy}">${esc(SHARE_ASK)}</p>
    ${dots(0)}
    <p style="margin:8px 0 0;font-family:${SANS};font-size:13px;line-height:1.4;color:${C.muted}">Your goal: 10 people${many ? " for each page" : ""}. Send it on WhatsApp or post it on Facebook: every person who opens it counts.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>
  </td></tr>
</table>`;
}

/** The "Back my run" block in the plain-text version of the email, or "" when no runner has a page yet. */
export function giveText(people: EmailPerson[]) {
  const runners = people.filter((p) => p.give);
  if (!runners.length) return "";
  const many = runners.length > 1;
  return [
    "Back my run",
    `${many ? "Every runner here has a page of their own." : "You have a page of your own."} ${SHARE_ASK}`,
    ...runners.map((p) => (many ? `${p.name}: ${p.give}` : p.give!)),
  ].join("\n");
}

function button(text: string, href: string) {
  return `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto">
  <tr><td align="center" bgcolor="${C.forest}" style="border-radius:999px;background:${C.forest}">
    <a href="${esc(href)}" target="_blank" style="display:inline-block;padding:16px 34px;font-family:${SANS};font-size:16px;font-weight:bold;line-height:1;color:${C.white};text-decoration:none;border-radius:999px">${esc(text)} &rarr;</a>
  </td></tr>
</table>`;
}

/** Everything one email is made of; frame() lays it out the same way for bookings and gifts. */
type Frame = {
  headline: string;
  /** The small red line above the headline. */
  eyebrow: string;
  /** A photo in public/email, without ".jpg". */
  hero: string;
  /** The words, as plain text. */
  text: string;
  /** Built HTML under the words: a booking's details, a receipt, progress. "" for none. */
  panel: string;
  /** Built HTML under the panel (the "Back my run" block). */
  after?: string;
  button: string;
  link: string;
  site: string;
  contact: EmailData["contact"];
  /** Why this email came, in the footer, before the site link: "because of a booking at". */
  why: string;
};

function frame(f: Frame) {
  const site = f.site.replace(/\/$/, "");
  const img = (file: string) => `${site}/email/${file}`;
  const preheader = f.text.replace(/\s+/g, " ").trim().slice(0, 140);
  const contact = [f.contact.email, f.contact.phone || f.contact.whatsapp].filter(Boolean).map((x) => esc(x!)).join(" &nbsp;·&nbsp; ");
  const stripe = (c: string) => `<td width="33%" height="6" style="background:${c};font-size:0;line-height:0">&nbsp;</td>`;

  return `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${esc(f.headline)}</title>
<style>
  body { margin:0; padding:0; width:100% !important; -webkit-text-size-adjust:100%; }
  img { border:0; outline:none; text-decoration:none; display:block; }
  a { color:${C.forest}; }
  @media (max-width: 620px) {
    .wrap { padding:12px 8px !important; }
    .pad { padding-left:22px !important; padding-right:22px !important; }
    .h1 { font-size:26px !important; }
    .stack { display:block !important; width:100% !important; box-sizing:border-box; }
    .logo-r4i { width:112px !important; height:auto !important; }
    .logo-nrif { width:104px !important; height:auto !important; }
    .bibcell { width:104px !important; padding:14px 6px !important; }
    .bibnum { font-size:26px !important; }
    .sep { border-top:1px solid ${C.line} !important; }
    .big { font-size:40px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.page}">
<tr><td class="wrap" align="center" style="padding:28px 12px">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">

    <!-- Logos: NRIF and Run4Independence always together -->
    <tr><td style="background:${C.white};border-radius:20px 20px 0 0;padding:22px 28px" class="pad">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td valign="middle"><img class="logo-nrif" src="${img("nrif.png")}" width="122" height="40" alt="National Research &amp; Innovation Fund" style="width:122px;height:40px"></td>
        <td valign="middle" style="padding:0 16px"><div style="width:1px;height:36px;background:${C.line}"></div></td>
        <td valign="middle"><img class="logo-r4i" src="${img("r4i.png")}" width="132" height="50" alt="Run for Independence" style="width:132px;height:50px"></td>
      </tr></table>
    </td></tr>

    <!-- Flag stripe -->
    <tr><td style="font-size:0;line-height:0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${stripe(C.ember)}${stripe(C.royal)}${stripe(C.forest)}</tr></table></td></tr>

    <!-- Photo -->
    <tr><td style="background:${C.navy};font-size:0;line-height:0"><img src="${img(`${f.hero}.jpg`)}" width="600" alt="" style="width:100%;max-width:600px;height:auto"></td></tr>

    <!-- Headline and words -->
    <tr><td class="pad" style="background:${C.white};padding:30px 40px 6px">
      ${label(f.eyebrow, C.ember)}
      <h1 class="h1" style="margin:4px 0 18px;font-family:${SANS};font-size:30px;line-height:1.15;font-weight:bold;letter-spacing:-0.5px;color:${C.navy}">${esc(f.headline)}</h1>
      ${paragraphs(f.text)}
    </td></tr>

    <!-- The details: a booking's reference, bibs or run window; a gift's receipt; progress -->
    ${f.panel ? `<tr><td class="pad" style="background:${C.white};padding:6px 40px 8px">${f.panel}</td></tr>` : ""}
    ${f.after ? `<tr><td class="pad" style="background:${C.white};padding:14px 40px 8px">${f.after}</td></tr>` : ""}

    <!-- Button -->
    <tr><td class="pad" align="center" style="background:${C.white};padding:26px 40px 10px">${button(f.button, f.link)}</td></tr>
    <tr><td class="pad" align="center" style="background:${C.white};padding:6px 40px 32px;border-radius:0 0 20px 20px">
      <p style="margin:0;font-family:${SANS};font-size:13px;line-height:1.5;color:${C.faint}">Or open <a href="${esc(f.link)}" style="color:${C.muted};text-decoration:underline">${esc(bare(f.link))}</a></p>
    </td></tr>

    <tr><td style="height:16px;font-size:0;line-height:0">&nbsp;</td></tr>

    <!-- Footer -->
    <tr><td class="pad" style="background:${C.navy};border-radius:20px;padding:26px 32px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td width="52" valign="top"><img src="${img("nrif-tree-white.png")}" width="40" height="42" alt="" style="width:40px;height:42px"></td>
        <td valign="top">
          <p style="margin:0 0 6px;font-family:${SANS};font-size:15px;line-height:1.3;font-weight:bold;color:${C.white}">National Research &amp; Innovation Fund</p>
          <p style="margin:0 0 10px;font-family:${SANS};font-size:13px;line-height:1.55;color:#b9c3d8">Run for Independence 2027 raises money for research and innovation in The Gambia. Thank you for running with us.</p>
          ${contact ? `<p style="margin:0 0 10px;font-family:${SANS};font-size:13px;line-height:1.5;color:${C.white}">${contact}</p>` : ""}
          <p style="margin:0;font-family:${SANS};font-size:12px;line-height:1.5;color:#8796b4">You are getting this email ${esc(f.why)} <a href="${esc(site)}" style="color:#b9c3d8;text-decoration:underline">${esc(bare(site))}</a>. Reply to reach the NRIF team.</p>
        </td>
      </tr></table>
    </td></tr>

  </table>
</td></tr>
</table>
</body>
</html>`;
}

export function emailHtml(d: EmailData) {
  const design = DESIGN[d.templateId] ?? { kind: "plain" as Kind, headline: "Run for Independence", button: "Open my booking", hero: "hero-raceday" };
  return frame({
    headline: fill(design.headline, d.vars),
    eyebrow: design.kind === "virtual" ? `${RUN.name} · Virtual run, ${RUN.virtualWindow}` : `${RUN.name} · ${RUN.dateShort}`,
    hero: design.hero,
    text: d.text,
    panel: design.kind === "plain" ? "" : panel(design.kind, d),
    after: design.give ? giveBlock(d.people) : "",
    button: design.button,
    link: d.link,
    site: d.site,
    contact: d.contact,
    why: "because of a booking at",
  });
}

/* ---------- gifts (Back my run) ---------- */

export type GiftEmailData = {
  /**
   * thanks: the giver's receipt. runner: "someone backed you", to the runner. nudge: share with 10 people. intro: the
   * one-off to runners confirmed before Back my run began, telling them they have a page.
   */
  kind: "thanks" | "runner" | "nudge" | "intro";
  text: string;
  headline: string;
  button: string;
  link: string;
  site: string;
  contact: EmailData["contact"];
  /** amount: shown on the giver's receipt only; null everywhere else. runner: the runner's public name, or null (to the fund). */
  gift?: { reference: string; amount: string | null; runner: string | null };
  /** The runner email: who backed them and what they wrote (never the amount). */
  supporter?: { name: string; message: string | null };
  /** The nudge: how far a single page has got. */
  progress?: { reached: number; goal: number };
  /** The nudge for a booking with more than one runner: each page and how far it has got. */
  pages?: { name: string; url: string; reached: number; goal: number }[];
};

/** The giver's receipt: the reference, what they gave, and where it went. */
function receiptPanel(g: NonNullable<GiftEmailData["gift"]>) {
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.paper};border:1px solid ${C.line};border-radius:16px">
  <tr><td style="padding:22px 24px 20px">
    ${label("Your receipt")}
    <p style="margin:0;font-family:${MONO};font-size:30px;line-height:1.1;font-weight:bold;letter-spacing:3px;color:${C.navy}">${esc(g.reference)}</p>
    <p style="margin:8px 0 0;font-family:${SANS};font-size:14px;line-height:1.5;color:${C.muted}">Keep this email as your receipt. Quote the reference if you contact NRIF about your gift.</p>
  </td></tr>
  <tr><td style="padding:0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      ${g.amount ? `<td class="stack" width="50%" valign="top" style="padding:16px 24px;border-top:1px solid ${C.line}">${label("Your gift")}<p style="margin:0;font-family:${HEAVY};font-size:22px;line-height:1.2;color:${C.forest}">${esc(g.amount)}</p></td>` : ""}
      <td class="stack${g.amount ? " sep" : ""}" width="${g.amount ? "50%" : "100%"}" valign="top" style="padding:16px 24px;border-top:1px solid ${C.line}">${label("Goes to")}<p style="margin:0;font-family:${SANS};font-size:17px;line-height:1.3;font-weight:bold;color:${C.navy}">NRIF's Endowment Fund</p><p style="margin:4px 0 0;font-family:${SANS};font-size:13px;line-height:1.4;color:${C.muted}">${g.runner ? `through ${esc(g.runner)}'s run` : "given straight to the fund"}</p></td>
    </tr></table>
  </td></tr>
</table>`;
}

/** To the runner: who backed them and their message. No amount: that stays between the giver and NRIF. */
function backedPanel(s: NonNullable<GiftEmailData["supporter"]>) {
  const initial = (s.name.trim()[0] ?? "+").toUpperCase();
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.forest50}" style="background:${C.forest50};border:1px solid ${C.forest100};border-radius:16px;border-collapse:separate">
  <tr><td style="padding:20px 22px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      <td width="56" valign="top"><div style="width:44px;height:44px;border-radius:50%;background:${C.forest};color:${C.white};font-family:${HEAVY};font-size:20px;line-height:44px;text-align:center">${esc(initial)}</div></td>
      <td valign="middle">
        ${label("New supporter", C.forest)}
        <p style="margin:0;font-family:${SANS};font-size:18px;line-height:1.3;font-weight:bold;color:${C.navy}">${esc(s.name)}</p>
      </td>
    </tr></table>
    ${
      s.message
        ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:14px"><tr><td style="border-left:3px solid ${C.ember};background:${C.white};border-radius:0 12px 12px 0;padding:12px 16px">
      <p style="margin:0;font-family:${SANS};font-size:16px;line-height:1.5;font-style:italic;color:${C.navy}">&ldquo;${esc(s.message)}&rdquo;</p>
    </td></tr></table>`
        : ""
    }
    <p style="margin:14px 0 0;font-family:${SANS};font-size:13px;line-height:1.5;color:${C.muted}">Their gift goes to NRIF's Endowment Fund, for research and innovation in The Gambia. Your page shows their name${s.message ? " and message" : ""}, never how much anyone gave.</p>
  </td></tr>
</table>`;
}

/**
 * The intro, to runners confirmed before Back my run began: their page (or each runner's in the booking), the goal of
 * 10 people, and how it works in three steps.
 */
function introPanel(d: GiftEmailData) {
  const pages = d.pages ?? [];
  if (!pages.length) return "";
  const many = pages.length > 1;
  const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;
  const rows = pages
    .map(
      (p) => `
  <tr><td style="padding:14px 0 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.white};border:1px solid ${C.forest100};border-radius:14px;border-collapse:separate">
      <tr><td style="padding:14px 16px">
        ${many ? `<p style="margin:0 0 2px;font-family:${SANS};font-size:16px;line-height:1.3;font-weight:bold;color:${C.navy}">${esc(p.name)}</p>` : label("Your page", C.forest)}
        <p style="margin:0 0 12px;font-family:${SANS};font-size:15px;line-height:1.4;word-break:break-all"><a href="${esc(p.url)}" target="_blank" style="color:${C.forest};font-weight:bold;text-decoration:underline">${esc(bare(p.url))}</a></p>
        ${pill(many ? `Open ${first(p.name)}'s page` : "Open my page", p.url)}
      </td></tr>
    </table>
  </td></tr>`,
    )
    .join("");
  const steps: [string, string, string][] = [
    many
      ? [C.ember, "Share each link", "Send them on WhatsApp, post them on Facebook, or put each poster on your status."]
      : [C.ember, "Share your link", "Send it on WhatsApp, post it on Facebook, or put your poster on your status."],
    many
      ? [C.royal, "Friends and family back them", "They give by card or mobile money in a minute. Their name and message appear on the runner's page."]
      : [C.royal, "Friends and family back you", "They give by card or mobile money in a minute. Their name and message appear on your page."],
    [C.forest, "It all goes to NRIF's Endowment Fund", "For research and innovation in The Gambia. Pages never show how much anyone gave."],
  ];
  const stepRows = steps
    .map(
      ([color, title, line], i) => `<tr>
      <td width="44" valign="top" style="padding:${i ? 14 : 4}px 0 0"><div style="width:30px;height:30px;border-radius:50%;background:${color};color:${C.white};font-family:${HEAVY};font-size:15px;line-height:30px;text-align:center">${i + 1}</div></td>
      <td valign="top" style="padding:${i ? 14 : 4}px 0 0"><p style="margin:0 0 2px;font-family:${SANS};font-size:16px;line-height:1.35;font-weight:bold;color:${C.navy}">${esc(title)}</p><p style="margin:0;font-family:${SANS};font-size:14px;line-height:1.5;color:${C.muted}">${esc(line)}</p></td>
    </tr>`,
    )
    .join("");
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.forest50}" style="background:${C.forest50};border:1px solid ${C.forest100};border-radius:16px;border-collapse:separate">
  <tr><td style="padding:22px 24px 22px">
    ${label("Back my run", C.ember)}
    <p style="margin:0 0 8px;font-family:${HEAVY};font-size:21px;line-height:1.2;color:${C.navy}">${many ? "Share each page with 10 people" : "Share it with 10 people"}</p>
    ${dots(0)}
    <p style="margin:8px 0 0;font-family:${SANS};font-size:13px;line-height:1.4;color:${C.muted}">Every person who opens ${many ? "a" : "your"} link counts, and so does each time you share it.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>
  </td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:16px;background:${C.white};border:1px solid ${C.line};border-radius:16px;border-collapse:separate">
  <tr><td style="padding:20px 24px 22px">
    ${label("How it works")}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${stepRows}</table>
  </td></tr>
</table>`;
}

/** The nudge: how many people each page has reached, out of 10, as ten dots. */
function progressPanel(d: GiftEmailData) {
  const pages = d.pages?.length ? d.pages : d.progress ? [{ name: "", url: "", reached: d.progress.reached, goal: d.progress.goal }] : [];
  if (!pages.length) return "";
  if (pages.length === 1) {
    const p = pages[0]!;
    const n = Math.min(p.reached, p.goal);
    return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.paper};border:1px solid ${C.line};border-radius:16px">
  <tr><td style="padding:22px 24px">
    ${label("Shared with so far")}
    <p class="big" style="margin:0 0 14px;font-family:${HEAVY};font-size:46px;line-height:1;color:${C.navy}">${n} <span style="font-family:${SANS};font-size:20px;font-weight:bold;color:${C.muted}">of ${p.goal} people</span></p>
    ${dots(n, p.goal, 20)}
    <p style="margin:12px 0 0;font-family:${SANS};font-size:13px;line-height:1.5;color:${C.muted}">Each person who opens your link counts, and so does each time you share it.</p>
  </td></tr>
</table>`;
  }
  const rows = pages
    .map((p, i) => {
      const n = Math.min(p.reached, p.goal);
      return `<tr><td style="padding:16px 20px;${i ? `border-top:1px solid ${C.line}` : ""}">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td valign="top"><p style="margin:0 0 2px;font-family:${SANS};font-size:16px;line-height:1.3;font-weight:bold;color:${C.navy}">${esc(p.name)}</p>
        <p style="margin:0 0 10px;font-family:${SANS};font-size:13px;line-height:1.4;word-break:break-all"><a href="${esc(p.url)}" style="color:${C.forest};font-weight:bold;text-decoration:underline">${esc(bare(p.url))}</a></p></td>
        <td valign="top" align="right" style="white-space:nowrap"><p style="margin:0;font-family:${HEAVY};font-size:20px;line-height:1.2;color:${n >= p.goal ? C.forest : C.navy}">${n}<span style="font-family:${SANS};font-size:13px;font-weight:bold;color:${C.muted}"> of ${p.goal}</span></p></td>
      </tr></table>
      ${dots(n, p.goal, 14)}
    </td></tr>`;
    })
    .join("");
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.white};border:1px solid ${C.line};border-radius:16px;border-collapse:separate">
  <tr><td style="padding:18px 20px 4px;background:${C.paper};border-radius:16px 16px 0 0">${label("Shared with so far")}</td></tr>
  ${rows}
</table>`;
}

export function giftEmailHtml(d: GiftEmailData) {
  const panelHtml =
    d.kind === "thanks"
      ? d.gift
        ? receiptPanel(d.gift)
        : ""
      : d.kind === "runner"
        ? backedPanel(d.supporter ?? { name: d.headline.replace(/ backed your run.*$/, ""), message: null })
        : d.kind === "intro"
          ? introPanel(d)
          : progressPanel(d);
  return frame({
    headline: d.headline,
    eyebrow: d.kind === "thanks" ? `NRIF Endowment Fund · ${RUN.name} ${RUN.edition}` : `Back my run · ${RUN.dateShort}`,
    hero: d.kind === "thanks" ? "hero-held" : d.kind === "runner" ? "hero-in" : "hero-raceday",
    text: d.text,
    panel: panelHtml,
    button: d.button,
    link: d.link,
    site: d.site,
    contact: d.contact,
    why: d.kind === "thanks" ? "because you gave to NRIF's Endowment Fund at" : "because of a booking at",
  });
}
