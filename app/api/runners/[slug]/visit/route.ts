import { z } from "zod";
import { body, json, route } from "@/lib/server/http";
import { recordVisit } from "@/lib/server/fundraising";

/** Someone opened a runner's page: one count per browser (a random id the browser keeps), toward the runner's 10. */
export const POST = route(async (req: Request, ctx: RouteContext<"/api/runners/[slug]/visit">) => {
  const { slug } = await ctx.params;
  const { visitor } = await body(req, z.object({ visitor: z.string().min(8).max(64) }));
  await recordVisit(slug, visitor);
  return json({ ok: true });
});
