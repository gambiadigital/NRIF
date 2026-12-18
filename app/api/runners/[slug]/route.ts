import { HttpError, json, route } from "@/lib/server/http";
import { publicFundraiser } from "@/lib/server/fundraising";

/** A runner's public page: who they are, their event, their words and their supporters (names and messages, no amounts). */
export const GET = route(async (_req: Request, ctx: RouteContext<"/api/runners/[slug]">) => {
  const { slug } = await ctx.params;
  const f = await publicFundraiser(slug);
  if (!f) throw new HttpError(404, "We could not find that runner");
  return json(f);
});
