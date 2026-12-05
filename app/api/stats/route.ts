import { q, settings } from "@/lib/server/db";
import { json, route } from "@/lib/server/http";

/*
 * The landing page's public numbers. NRIF's call (2026-12-05): no money raised and no running counts in public, so
 * only the goal and the team names go out. Staff see the real figures in the admin Overview.
 */
export const GET = route(async () => {
  const [teams, s] = await Promise.all([
    q<{ code: string; name: string; kind: string }>(
      "select t.code, t.name, t.kind from teams t left join bookings b on b.team_code = t.code and b.status = 'paid' left join participants p on p.booking_id = b.id group by t.code order by count(p.id) desc, t.name limit 5",
    ),
    settings(["fund_goal_gmd"]),
  ]);
  return json({ goal: Number(s.fund_goal_gmd || 20_000_000), teams });
});
