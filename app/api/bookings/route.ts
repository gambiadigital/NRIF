import { json, route } from "@/lib/server/http";
import { BookingIn, createBooking, noteFailedFinish } from "@/lib/server/bookings";
import { ZodError } from "zod";

export const POST = route(async (req: Request) => {
  const raw = (await req.json().catch(() => null)) as { order?: { id?: unknown } } | null;
  try {
    const created = await createBooking(BookingIn.parse(raw));
    return json(created, 201);
  } catch (e) {
    // Whatever stops a paid registration is written down for staff, then answered as usual.
    const message = e instanceof ZodError ? (e.issues[0]?.message ?? "invalid form") : e instanceof Error ? e.message : String(e);
    await noteFailedFinish(raw?.order?.id, message);
    throw e;
  }
});
