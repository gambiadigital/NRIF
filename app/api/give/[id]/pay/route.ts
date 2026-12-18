import type { NextRequest } from "next/server";
import { HttpError, json, route } from "@/lib/server/http";
import { giftFor, giftView } from "@/lib/server/fundraising";
import { startGiftCheckout } from "@/lib/server/modempay";
import { siteUrl } from "@/lib/server/messages";

/** Another try at Modem Pay's page for a gift that has not gone through (a declined card, a wallet that timed out). */
export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/give/[id]/pay">) => {
  const { id } = await ctx.params;
  const token = req.nextUrl.searchParams.get("t") ?? "";
  const d = await giftFor(id, token);
  if (!d) throw new HttpError(404, "We could not find that gift");
  if (d.status === "paid") throw new HttpError(409, "This gift has already gone through. Thank you!");
  if (d.status === "cancelled") throw new HttpError(409, "This gift was not paid in time. Start a new one.");
  const view = await giftView(d);
  const back = `${siteUrl()}/give/thanks?gift=${d.id}&t=${encodeURIComponent(token)}`;
  const s = await startGiftCheckout(d, view.runner?.name ?? null, { back, site: siteUrl() });
  return json({ url: s.url });
});
