import { body, json, route } from "@/lib/server/http";
import { GiftIn, createGift } from "@/lib/server/fundraising";
import { startGiftCheckout } from "@/lib/server/modempay";
import { siteUrl } from "@/lib/server/messages";

/*
 * A gift to NRIF's Endowment Fund, through a runner's page (slug) or straight to the fund (slug null). The gift is
 * recorded, then the browser goes to Modem Pay (card or mobile money) and comes back to /give/thanks, which checks
 * the payment with Modem Pay before thanking anyone.
 */
export const POST = route(async (req: Request) => {
  const input = await body(req, GiftIn);
  const { donation: d, fundraiser } = await createGift(input);
  const back = `${siteUrl()}/give/thanks?gift=${d.id}&t=${encodeURIComponent(d.token)}`;
  const s = await startGiftCheckout(d, fundraiser?.name ?? null, { back, site: siteUrl() });
  return json({ id: d.id, token: d.token, reference: d.reference, url: s.url }, 201);
});
