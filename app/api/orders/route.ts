import { body, json, route } from "@/lib/server/http";
import { OrderIn, createOrder, orderView } from "@/lib/server/orders";
import { startOrderCheckout } from "@/lib/server/modempay";
import { siteUrl } from "@/lib/server/messages";

/*
 * Pay first. Card and mobile money: the order is opened and the browser goes to Modem Pay; it comes back to the
 * payment step, which checks the payment before letting them on. Ecobank, Remitly/ACE (and Wave or Yonna if Modem Pay
 * is off): the person has paid and gives the reference from their receipt; the order is claimed and they go on.
 */
export const POST = route(async (req: Request) => {
  const input = await body(req, OrderIn);
  const o = await createOrder(input);
  const view = await orderView(o);
  if (o.status !== "open") return json({ order: view, token: o.token }, 201);
  const back = `${siteUrl()}/register/payment?order=${o.id}&t=${encodeURIComponent(o.token)}`;
  const s = await startOrderCheckout(o, { back, site: siteUrl() });
  return json({ order: view, token: o.token, url: s.url }, 201);
});
