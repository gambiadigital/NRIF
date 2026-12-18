import type { NextRequest } from "next/server";
import { HttpError, json, route } from "@/lib/server/http";
import { giftFor, giftView } from "@/lib/server/fundraising";
import { cardEnabled, settleGiftCheckouts } from "@/lib/server/modempay";

/** Back from Modem Pay: ask Modem Pay (through our server) whether the gift is in. The answer never comes from the URL. */
export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/give/[id]/check">) => {
  const { id } = await ctx.params;
  const token = req.nextUrl.searchParams.get("t") ?? "";
  const d = await giftFor(id, token);
  if (!d) throw new HttpError(404, "We could not find that gift");
  if (d.status === "paid" || !cardEnabled()) return json({ outcome: d.status === "paid" ? "paid" : "waiting", gift: await giftView(d) });
  const outcome = await settleGiftCheckouts(d.id);
  return json({ outcome, gift: await giftView((await giftFor(id, token))!) });
});
