/*
 * Shared by the server (which sends the emails) and the admin Messages page (which previews them): the subject line for
 * each template, and how {placeholders} are filled in.
 */

export const SUBJECTS: Record<string, string> = {
  received: "We're checking your payment: {ref}",
  pending: "Your place is held: reference {ref}",
  reminder3: "Reminder: your place is held until {hold}",
  confirm: "You're in! {event}, bib {bib}",
  "confirm-virtual": "You're in! {event}, e-bib {bib}",
  "race-7": "7 days to go: Run for Independence",
  "race-1": "Tomorrow: gates open at 06:30",
  "virtual-open": "Your run window is open",
};

export const DEFAULT_SUBJECT = "Run for Independence";

/**
 * Emails with no staff-editable template behind them (Back my run, 2026-12-18): written by the server with their own
 * words and design, stored whole in the outbox. Their names, for Admin → Messages and the booking drawer.
 */
export const SYSTEM_EMAILS: Record<string, string> = {
  "gift-thanks": "Gift receipt",
  "gift-runner": "Someone backed a runner",
  "share-nudge": "Share nudge (10 people)",
};

export function render(body: string, vars: Record<string, string>) {
  return body.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
}

export const subjectFor = (templateId: string, vars: Record<string, string>) => render(SUBJECTS[templateId] ?? DEFAULT_SUBJECT, vars);

/** What every email ends with, under the template's own text. */
export const emailFooter = (link: string) => `Open your booking: https://${link}\n\nNational Research & Innovation Fund`;
