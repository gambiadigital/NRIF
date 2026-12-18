import { q, one } from "@/lib/server/db";
import { json, requireAdmin, route } from "@/lib/server/http";
import { SHARE_GOAL } from "@/lib/server/fundraising";

/*
 * Back my run, for NRIF: every gift (paid, waiting, cancelled) with who it backed, the totals, the runners who have
 * raised most, and how many runners have shared with 10 people. Amounts are only ever shown here and to the giver.
 */
export const GET = route(async () => {
  await requireAdmin();
  const [gifts, totals, top, sharing] = await Promise.all([
    q(
      `select d.id, d.reference, d.status, d.amount::float as amount, d.quoted_amount::float as quoted_amount, d.quoted_currency, d.method,
              d.payer_from, d.donor_name, d.donor_email, d.message, d.anonymous, d.created_at, d.paid_at,
              f.slug, p.full_name as runner, b.reference as booking_reference
         from donations d
         left join fundraisers f on f.id = d.fundraiser_id
         left join participants p on p.id = f.participant_id
         left join bookings b on b.id = f.booking_id
        order by coalesce(d.paid_at, d.created_at) desc
        limit 1000`,
    ),
    one<{ raised: number; gifts: number; open: number; givers_today: number; via_runners: number; to_fund: number }>(
      `select coalesce(sum(amount) filter (where status = 'paid'), 0)::float as raised,
              count(*) filter (where status = 'paid')::int as gifts,
              count(*) filter (where status = 'open')::int as open,
              count(*) filter (where status = 'paid' and paid_at > now() - interval '1 day')::int as givers_today,
              coalesce(sum(amount) filter (where status = 'paid' and fundraiser_id is not null), 0)::float as via_runners,
              coalesce(sum(amount) filter (where status = 'paid' and fundraiser_id is null), 0)::float as to_fund
         from donations`,
    ),
    q(
      `select f.slug, p.full_name as runner, b.reference as booking_reference, count(d.id)::int as gifts, sum(d.amount)::float as raised
         from donations d join fundraisers f on f.id = d.fundraiser_id
         join participants p on p.id = f.participant_id join bookings b on b.id = f.booking_id
        where d.status = 'paid'
        group by 1, 2, 3 order by raised desc limit 15`,
    ),
    one<{ pages: number; reached: number; started: number }>(
      `with r as (
         select f.id,
                greatest((select count(*) from fundraiser_hits h where h.fundraiser_id = f.id and h.kind = 'share'),
                         (select count(*) from fundraiser_hits h where h.fundraiser_id = f.id and h.kind = 'visit')) as n
           from fundraisers f)
       select count(*)::int as pages, count(*) filter (where n >= $1)::int as reached, count(*) filter (where n > 0)::int as started from r`,
      [SHARE_GOAL],
    ),
  ]);
  return json({ gifts, totals, top, sharing, goal: SHARE_GOAL });
});
