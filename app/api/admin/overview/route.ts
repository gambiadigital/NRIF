import { q, one, settings } from "@/lib/server/db";
import { json, requireAdmin, route } from "@/lib/server/http";
import { visibleActor } from "@/lib/server/admin";
import { toGMD } from "@/lib/format";

export const GET = route(async () => {
  await requireAdmin();
  const [k, daily, byEvent, bySource, residence, cities, activity, s, money, gifts] = await Promise.all([
  one<{ entries: number; bookings: number; pending: number; pending_late: number; claimed: number; today: number }>(
    `select
       (select count(*)::int from participants p join bookings b on b.id = p.booking_id where b.status = 'paid') as entries,
       (select count(*)::int from bookings where status = 'paid') as bookings,
       (select count(*)::int from bookings where status = 'pending' and hold_until > now()) as pending,
       (select count(*)::int from bookings where status = 'pending' and hold_until > now() and created_at < now() - interval '3 days') as pending_late,
       (select count(*)::int from bookings where status = 'pending' and payer_claimed_at is not null) as claimed,
       (select count(*)::int from participants p join bookings b on b.id = p.booking_id where b.created_at > now() - interval '1 day') as today`,
  ),
  q<{ day: string; n: number }>(
    `select to_char(d, 'YYYY-MM-DD') as day, coalesce(x.n, 0)::int as n
       from generate_series(current_date - 29, current_date, interval '1 day') d
       left join (select date_trunc('day', b.created_at)::date as day, count(p.id) as n from bookings b join participants p on p.booking_id = b.id
                   where b.status <> 'cancelled' group by 1) x on x.day = d::date
      order by d`,
  ),
  q<{ id: string; name: string; n: number }>(
    // Retired events only show once they have confirmed entries.
    "select e.id, e.name, count(p.id) filter (where b.status = 'paid')::int as n from events e left join participants p on p.event_id = e.id left join bookings b on b.id = p.booking_id group by e.id having e.open or count(p.id) filter (where b.status = 'paid') > 0 order by e.sort",
  ),
  q<{ source: string; n: number }>(
    "select coalesce(b.source, 'direct') as source, count(p.id)::int as n from bookings b join participants p on p.booking_id = b.id where b.status = 'paid' group by 1 order by 2 desc",
  ),
  one<{ home: number; abroad: number; cities: number }>(
    `select count(*) filter (where b.residence = 'gambia')::int as home, count(*) filter (where b.residence = 'abroad')::int as abroad,
            (select count(distinct lower(split_part(city, ',', 1)))::int from bookings where status = 'paid' and residence = 'abroad' and coalesce(city,'') <> '') as cities
       from participants p join bookings b on b.id = p.booking_id where b.status = 'paid'`,
  ),
  q<{ city: string; n: number }>(
    "select initcap(split_part(city, ',', 1)) as city, count(*)::int as n from bookings where status = 'paid' and residence = 'abroad' and coalesce(city,'') <> '' group by 1 order by 2 desc limit 30",
  ),
  q<{ at: string; actor: string; text: string }>(`select at, actor, text from activity a where ${visibleActor("a")} order by at desc limit 60`),
  settings(["fund_goal_gmd"]),
  // Raised: confirmed bookings plus those whose payer says the money is sent, per currency.
  q<{ currency: string; amount: number }>(
    `select currency, sum(total)::float as amount from bookings
      where status = 'paid' or (status = 'pending' and payer_claimed_at is not null) group by 1`,
  ),
  // Back my run: gifts paid through Modem Pay (always dalasi), through a runner's page or straight to the fund.
  one<{ amount: number; n: number; runners: number }>(
    `select coalesce(sum(amount), 0)::float as amount, count(*)::int as n, count(*) filter (where fundraiser_id is not null)::int as runners
       from donations where status = 'paid'`,
  ),
  ]);
  const entriesRaised = Math.round(money.reduce((sum, m) => sum + toGMD(m.amount, m.currency), 0));
  const giftsRaised = Math.round(gifts?.amount ?? 0);
  return json({
    kpis: { ...k, raised: entriesRaised + giftsRaised, entriesRaised, giftsRaised, gifts: gifts?.n ?? 0, goal: Number(s.fund_goal_gmd || 20_000_000) },
    daily,
    byEvent,
    bySource,
    residence,
    cities,
    activity,
  });
});
