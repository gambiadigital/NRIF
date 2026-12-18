import type { NextRequest } from "next/server";
import { HttpError, json, route } from "@/lib/server/http";
import { giftFor, giftView } from "@/lib/server/fundraising";

/** The donor's own gift (the thank-you page), with the token from their link. */
export const GET = route(async (req: NextRequest, ctx: RouteContext<"/api/give/[id]">) => {
  const { id } = await ctx.params;
  const d = await giftFor(id, req.nextUrl.searchParams.get("t") ?? "");
  if (!d) throw new HttpError(404, "We could not find that gift");
  return json(await giftView(d));
});
