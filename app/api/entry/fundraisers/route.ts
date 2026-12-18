import type { NextRequest } from "next/server";
import { z } from "zod";
import { body, HttpError, json, route } from "@/lib/server/http";
import { currentBooking } from "@/lib/server/entry";
import { bookingFundraisers, setFundraiserMessage } from "@/lib/server/fundraising";
import { siteUrl } from "@/lib/server/messages";

/*
 * The booker's own view of their runners' pages (the confirmation page, My entry): each runner's link, their words,
 * and how far they are toward sharing with 10 people. Only for paid bookings: pages open once the entry is confirmed.
 * ?ref=&k= (the booking's own link) or the signed-in session, as for /api/entry.
 */
export const GET = route(async (req: NextRequest) => {
  const sp = req.nextUrl.searchParams;
  const b = await currentBooking(sp.get("ref"), sp.get("k"));
  if (b.status !== "paid") return json({ runners: [], open: false });
  return json({ runners: await bookingFundraisers(b.id, siteUrl()), open: true });
});

/** The runner's own words on their page (up to 400 characters). */
export const PATCH = route(async (req: NextRequest) => {
  const sp = req.nextUrl.searchParams;
  const b = await currentBooking(sp.get("ref"), sp.get("k"));
  if (b.status !== "paid") throw new HttpError(409, "Your page opens once your entry is confirmed");
  const input = await body(req, z.object({ participantId: z.uuid(), message: z.string().max(400) }));
  await setFundraiserMessage(b.id, input.participantId, input.message);
  return json({ ok: true });
});
