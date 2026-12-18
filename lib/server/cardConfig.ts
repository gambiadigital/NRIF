import "server-only";
import { MODEM_METHOD_IDS } from "@/lib/data";

/** Whether card payments (Modem Pay) are on, and in which currencies. Kept apart so bookings.ts can use it without a cycle. */
export const cardEnabled = () => !!process.env.MODEMPAY_SECRET_KEY;
export const cardCurrencies = () =>
  (process.env.MODEMPAY_CURRENCIES || "GMD")
    .split(",")
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);
export const cardTakes = (currency: string) => cardEnabled() && cardCurrencies().includes(currency.toUpperCase());

/**
 * The ways to pay that go through Modem Pay and are confirmed automatically (NRIF, 2026-12-18: "card, Wave and all the
 * mobile money"). MODEMPAY_METHODS can narrow the list (for example "card,wave"). A method left out falls back to the
 * manual way where there is one (Wave and Yonna: pay NRIF's number and give the reference).
 */
export const MODEM_METHODS = MODEM_METHOD_IDS;
export type ModemMethod = (typeof MODEM_METHODS)[number];
/** Modem Pay's network name for each wallet (GET /v1/payments/gateways lists them: all six were live on 2026-12-18). */
export const MODEM_NETWORK: Record<ModemMethod, string | null> = { card: null, wave: "wave", yonna: "yonna", afrimoney: "afrimoney", qmoney: "qmoney", aps: "aps", nafa: "nafa" };
export const modemMethods = (): ModemMethod[] => {
  if (!cardEnabled()) return [];
  const want = (process.env.MODEMPAY_METHODS || MODEM_METHODS.join(","))
    .split(",")
    .map((m) => m.trim().toLowerCase());
  return MODEM_METHODS.filter((m) => want.includes(m));
};
export const isModem = (method: string): method is ModemMethod => (modemMethods() as string[]).includes(method);
