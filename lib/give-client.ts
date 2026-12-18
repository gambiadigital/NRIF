"use client";

import { api } from "./client";

/*
 * Back my run, in the browser. A visit to a runner's page counts once per browser toward their 10 (a random id kept in
 * localStorage). The runner's own browser is remembered (the pages they were shown after registering), so opening their
 * own link never counts. Share taps are counted too, and the runner's progress comes back from each.
 */

const VISITOR = "r4i-visitor";
const OWN = "r4i-own-slugs";

function store(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function visitorId() {
  const s = store();
  let v = s?.getItem(VISITOR) ?? "";
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(v)) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    v = Array.from(bytes, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 24);
    s?.setItem(VISITOR, v);
  }
  return v;
}

export function ownSlugs(): string[] {
  try {
    const v = JSON.parse(store()?.getItem(OWN) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function markOwn(slugs: string[]) {
  const all = Array.from(new Set([...ownSlugs(), ...slugs])).slice(-20);
  store()?.setItem(OWN, JSON.stringify(all));
}

/** Counts this browser's visit to a runner's page (not the runner's own). Never throws. */
export function recordVisit(slug: string) {
  if (ownSlugs().includes(slug)) return;
  api(`/api/runners/${encodeURIComponent(slug)}/visit`, { json: { visitor: visitorId() } }).catch(() => {});
}

export type Progress = { shares: number; visits: number; reached: number; goal: number; done: boolean; supporters: number; raised: number };
export type ShareChannel = "whatsapp" | "facebook" | "x" | "email" | "sms" | "copy" | "native" | "poster" | "qr";

/** Counts a share tap; returns the runner's progress (or null if it could not be counted). */
export async function recordShare(slug: string, channel: ShareChannel) {
  try {
    const r = await api<{ progress: Progress | null }>(`/api/runners/${encodeURIComponent(slug)}/share`, { json: { channel } });
    return r.progress;
  } catch {
    return null;
  }
}

/** The words that go with a runner's link, written for the runner to send, or for a supporter passing it on. */
export function shareMessage(p: { name: string; event: string; url: string; virtual?: boolean }, by: "runner" | "supporter") {
  const when = p.virtual ? "this January, wherever I am" : "on 30 January at Independence Stadium";
  return by === "runner"
    ? `I'm running the ${p.event} for Run for Independence ${when}, for research and innovation in The Gambia. Back my run: every dalasi goes to NRIF's Endowment Fund. ${p.url}`
    : `${p.name} is running the ${p.event} for research and innovation in The Gambia. Back their run: every dalasi goes to NRIF's Endowment Fund. ${p.url}`;
}

/** Links that open each app with the message ready to send. */
export function shareLinks(text: string, url: string, subject: string) {
  const t = encodeURIComponent(text);
  return {
    whatsapp: `https://wa.me/?text=${t}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
    x: `https://twitter.com/intent/tweet?text=${t}`,
    sms: `sms:?&body=${t}`,
    email: `mailto:?subject=${encodeURIComponent(subject)}&body=${t}`,
  };
}

/** A photo for a runner's page and poster, the same one every time for the same page. */
export function photoFor(slug: string, virtual: boolean) {
  if (virtual) return "/media/london-virtual.webp";
  const pics = ["/media/start-line.webp", "/media/runner-woman.webp", "/media/runner-man.webp", "/media/finish.webp", "/media/team.webp"];
  let h = 0;
  for (const c of slug) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return pics[h % pics.length]!;
}
