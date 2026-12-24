import { CURRENCIES, GMD_PER_GBP, RUN, type Currency } from "./data";

export function money(amount: number, currency: Currency = "GMD", opts: { decimals?: boolean } = {}) {
  if (currency === "GMD") return `GMD ${Math.round(amount).toLocaleString("en-GB")}`;
  const c = CURRENCIES.find((x) => x.code === currency)!;
  const n = opts.decimals ? amount.toFixed(2) : Math.round(amount).toLocaleString("en-GB");
  return c.code === "SEK" ? `${n} kr` : `${c.symbol}${n}`;
}

export function compactGMD(n: number) {
  if (n >= 1_000_000) return `GMD ${parseFloat((n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 2))}m`;
  if (n >= 1000) return `GMD ${(n / 1000).toFixed(0)}k`;
  return `GMD ${n}`;
}

/** Any booking amount in dalasi (foreign currencies through GBP at GMD_PER_GBP). */
export function toGMD(amount: number, currency: string) {
  if (currency === "GMD") return amount;
  const c = CURRENCIES.find((x) => x.code === currency);
  return c ? (amount / c.perGBP) * GMD_PER_GBP : 0;
}

/** What a card payment is charged in dalasi. Modem Pay takes cards in GMD only, so pounds, dollars, euros and kronor
 * are converted at GMD_PER_GBP and rounded up to a whole dalasi; the payer's bank converts back. */
export function cardChargeGMD(amount: number, currency: string) {
  return currency === "GMD" ? amount : Math.ceil(toGMD(amount, currency));
}

/** Suggested amount for someone abroad, in their currency, rounded to a friendly number. */
export function suggested(gbp: number, currency: Currency) {
  const c = CURRENCIES.find((x) => x.code === currency) ?? CURRENCIES[0];
  const raw = gbp * c.perGBP;
  const step = currency === "SEK" ? 50 : 5;
  return Math.max(step, Math.round(raw / step) * step);
}

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * Dates of birth are kept as DD/MM/YYYY. People in the US write the month first, so a form left open from before the
 * month was chosen by name can hold 03/25/1980. There is no 25th month, so that can only be 25 March: turn it round.
 */
export function dayFirst(dob: string) {
  const m = dob.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m && Number(m[1]) >= 1 && Number(m[1]) <= 12 && Number(m[2]) > 12 && Number(m[2]) <= 31 ? `${m[2]}/${m[1]}/${m[3]}` : dob;
}

/** Day, month and year are all there, so a problem can be shown straight away instead of on Continue. */
export const dobFilled = (dob: string) => /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(dob);

/** What is wrong with a date of birth, in words for the person filling in the form, or null when it is a real one. */
export function dobProblem(dob: string): string | null {
  const [d = "", mo = "", y = ""] = dob.split("/");
  if (!d && !mo && !y) return "Enter the date of birth";
  if (!d) return "Enter the day";
  if (Number(d) < 1 || Number(d) > 31) return "Check the day: it should be from 1 to 31";
  if (!mo || Number(mo) < 1 || Number(mo) > 12) return "Choose the month";
  if (y.length < 4) return "Enter the full year, for example 1990";
  const days = new Date(Date.UTC(Number(y), Number(mo), 0)).getUTCDate();
  const month = MONTHS[Number(mo) - 1];
  if (Number(d) > days) return `Check the day: ${month}${mo === "02" ? ` ${y}` : ""} has ${days} days`;
  return raceDayAge(dob) === null ? "Check the year" : null;
}

/** Age on race day from a DD/MM/YYYY date of birth (the day may be one figure), or null when it is not a real date. */
export function raceDayAge(dob: string): number | null {
  const m = dob.match(/^(\d{1,2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const [, d, mo, y] = m.map(Number) as unknown as [number, number, number, number];
  const birth = new Date(Date.UTC(y, mo - 1, d));
  // Date.UTC rolls month 25 over into a later year, so the month is checked as well as the day.
  if (Number.isNaN(birth.getTime()) || birth.getUTCDate() !== d || birth.getUTCMonth() !== mo - 1) return null;
  const race = new Date(RUN.dateISO);
  let age = race.getUTCFullYear() - y;
  if (race.getUTCMonth() < mo - 1 || (race.getUTCMonth() === mo - 1 && race.getUTCDate() < d)) age--;
  return age >= 0 && age < 110 ? age : null;
}

export function category(age: number | null, gender: string) {
  if (age === null) return null;
  if (age < 18) return "Under 18";
  const who = gender === "Male" ? "Men" : gender === "Female" ? "Women" : "Open";
  if (age < 25) return `${who} 18 to 24`;
  const lo = Math.floor(age / 5) * 5;
  if (lo >= 70) return `${who} 70 and over`;
  return `${who} ${lo} to ${lo + 4}`;
}

export const COUNTRY_CODES = [
  { iso: "GM", dial: "+220", name: "The Gambia", pattern: [2, 3, 4], sample: "87 765 4321" },
  { iso: "GB", dial: "+44", name: "United Kingdom", pattern: [4, 6], sample: "7911 123456" },
  { iso: "US", dial: "+1", name: "United States", pattern: [3, 3, 4], sample: "404 555 0137" },
  { iso: "SE", dial: "+46", name: "Sweden", pattern: [2, 3, 2, 2], sample: "70 123 45 67" },
  { iso: "ES", dial: "+34", name: "Spain", pattern: [3, 3, 3], sample: "612 345 678" },
  { iso: "DE", dial: "+49", name: "Germany", pattern: [4, 7], sample: "1512 3456789" },
  { iso: "FR", dial: "+33", name: "France", pattern: [1, 2, 2, 2, 2], sample: "6 12 34 56 78" },
  { iso: "SN", dial: "+221", name: "Senegal", pattern: [2, 3, 2, 2], sample: "77 123 45 67" },
  { iso: "NG", dial: "+234", name: "Nigeria", pattern: [3, 3, 4], sample: "803 123 4567" },
  { iso: "CA", dial: "+1", name: "Canada", pattern: [3, 3, 4], sample: "416 555 0137" },
  { iso: "NO", dial: "+47", name: "Norway", pattern: [3, 2, 3], sample: "412 34 567" },
  { iso: "DK", dial: "+45", name: "Denmark", pattern: [2, 2, 2, 2], sample: "20 12 34 56" },
  { iso: "NL", dial: "+31", name: "Netherlands", pattern: [1, 4, 4], sample: "6 1234 5678" },
  { iso: "BE", dial: "+32", name: "Belgium", pattern: [3, 2, 2, 2], sample: "470 12 34 56" },
  { iso: "IT", dial: "+39", name: "Italy", pattern: [3, 3, 4], sample: "312 345 6789" },
  { iso: "GH", dial: "+233", name: "Ghana", pattern: [2, 3, 4], sample: "24 123 4567" },
  { iso: "SL", dial: "+232", name: "Sierra Leone", pattern: [2, 6], sample: "76 123456" },
  { iso: "AE", dial: "+971", name: "United Arab Emirates", pattern: [2, 3, 4], sample: "50 123 4567" },
  { iso: "QA", dial: "+974", name: "Qatar", pattern: [4, 4], sample: "3312 3456" },
];

/** The phone country for a city picked at step 1, such as "London, United Kingdom" → GB. Null if we do not know it. */
export function isoForCity(city: string) {
  const country = city.split(",").at(-1)?.trim().toLowerCase();
  return COUNTRY_CODES.find((c) => c.name.toLowerCase() === country)?.iso ?? null;
}

export function formatPhone(digits: string, iso: string) {
  const c = COUNTRY_CODES.find((x) => x.iso === iso) ?? COUNTRY_CODES[0];
  const max = c.pattern.reduce((a, b) => a + b, 0);
  const d = digits.replace(/\D/g, "").slice(0, max);
  const parts: string[] = [];
  let i = 0;
  for (const len of c.pattern) {
    if (i >= d.length) break;
    parts.push(d.slice(i, i + len));
    i += len;
  }
  return parts.join(" ");
}

export function phoneMax(iso: string) {
  const c = COUNTRY_CODES.find((x) => x.iso === iso) ?? COUNTRY_CODES[0];
  return c.pattern.reduce((a, b) => a + b, 0);
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function padBib(n: number) {
  return n < 1000 ? String(n).padStart(4, "0") : String(n);
}
