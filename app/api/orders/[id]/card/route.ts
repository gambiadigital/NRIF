import type { NextRequest } from "next/server";
import { HttpError, json, route } from "@/lib/server/http";
import { orderFor } from "@/lib/server/orders";
import { startOrderCheckout } from "@/lib/server/modempay";
import { siteUrl } from "@/lib/server/messages";

/**
 * Another try at Modem Pay's page for an order that is not paid yet (a declined card, a wallet payment that timed out,
 * a closed tab). The path still says "card" so links from before mobile money keep working.
 */
export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/orders/[id]/card">) => {
  const { id } = await ctx.params;
  const token = req.nextUrl.searchParams.get("t") ?? "";
  const o = await orderFor(id, token);
  if (!o) throw new HttpError(404, "We could not find that payment");
  const back = `${siteUrl()}/register/payment?order=${o.id}&t=${encodeURIComponent(token)}`;
  const s = await startOrderCheckout(o, { back, site: siteUrl() });
  return json({ url: s.url });
});
