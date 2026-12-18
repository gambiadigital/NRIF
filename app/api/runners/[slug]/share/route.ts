import { z } from "zod";
import { body, json, route } from "@/lib/server/http";
import { recordShare } from "@/lib/server/fundraising";

/** The runner (or a supporter) shared the page: counted, and the runner's progress toward 10 comes back. */
export const POST = route(async (req: Request, ctx: RouteContext<"/api/runners/[slug]/share">) => {
  const { slug } = await ctx.params;
  const { channel } = await body(req, z.object({ channel: z.string().max(20) }));
  return json({ progress: await recordShare(slug, channel) });
});
