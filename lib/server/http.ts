import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { ZodError, type ZodType } from "zod";
import { ADMIN_COOKIE, ENTRY_COOKIE, unseal, type AdminSession, type EntrySession } from "./session";

export class HttpError extends Error {
  /** step: where in the sign-up the person can put it right (details, participants, waiver, payment). */
  constructor(public status: number, message: string, public step?: string) {
    super(message);
  }
}

/** The sign-up step a form problem belongs to, from the path of the field zod rejected. */
function stepOf(path: PropertyKey[] | undefined) {
  const top = String(path?.[0] ?? "");
  // The first runner's own name and date of birth are on the details step.
  if (top === "participants") return path?.[1] === 0 && (path[2] === "dob" || path[2] === "fullName") ? "details" : "participants";
  if (top === "contact") return "details";
  if (top === "consents") return "waiver";
  if (top === "order") return "payment";
  return undefined;
}

export const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

/** Wraps a route handler: request-time only, typed errors become JSON, anything else is a logged 500. */
export function route<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    await connection();
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message, ...(e.step ? { step: e.step } : {}) }, e.status);
      if (e instanceof ZodError) {
        const step = stepOf(e.issues[0]?.path);
        return json({ error: e.issues[0]?.message ?? "Check the form and try again", ...(step ? { step } : {}), issues: e.issues }, 400);
      }
      console.error(e);
      return json({ error: "Something went wrong on our side. Please try again." }, 500);
    }
  };
}

export async function body<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpError(400, "Expected a JSON body");
  }
  return schema.parse(raw);
}

export async function requireAdmin(): Promise<AdminSession> {
  const s = await unseal<AdminSession>((await cookies()).get(ADMIN_COOKIE)?.value, "admin");
  if (!s) throw new HttpError(401, "Please sign in again");
  return s;
}

export async function entrySession(): Promise<EntrySession | null> {
  return unseal<EntrySession>((await cookies()).get(ENTRY_COOKIE)?.value, "entry");
}
