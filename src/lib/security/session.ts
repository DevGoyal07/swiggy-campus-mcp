import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const DEFAULT_STUDENT_ID = "stu_arjun";
const STUDENT_COOKIE = "sc_student";
const OAUTH_COOKIE = "sc_oauth_state";
type Purpose = "student" | "oauth-state";

function signature(purpose: Purpose, value: string): Buffer {
  const secret = process.env.ENCRYPTION_SECRET;
  if (!secret || !/^[0-9a-f]{64}$/i.test(secret)) throw new Error("ENCRYPTION_SECRET must be 64 hex characters (32 bytes).");
  // A separate derived key, so cookies and token encryption never share one.
  const key = Buffer.from(hkdfSync("sha256", Buffer.from(secret, "hex"), "", "swiggy-campus/cookies/v1", 32));
  return createHmac("sha256", key).update(`${purpose}:${value}`).digest();
}

export const signValue = (purpose: Purpose, value: string): string => `${value}.${signature(purpose, value).toString("base64url")}`;

export function verifyValue(purpose: Purpose, signed: string | undefined): string | undefined {
  const dot = signed?.lastIndexOf(".") ?? -1;
  if (!signed || dot < 1) return undefined;
  const value = signed.slice(0, dot);
  const given = Buffer.from(signed.slice(dot + 1), "base64url");
  const expected = signature(purpose, value);
  return given.length === expected.length && timingSafeEqual(given, expected) ? value : undefined;
}

const options = (maxAge: number) => ({ httpOnly: true, sameSite: "lax" as const, path: "/", maxAge });

/** The signed-in student. First visits become the demo student; request bodies are never trusted. */
export async function getSessionStudentId(): Promise<string> {
  const jar = await cookies();
  const current = verifyValue("student", jar.get(STUDENT_COOKIE)?.value);
  if (current) return current;
  jar.set(STUDENT_COOKIE, signValue("student", DEFAULT_STUDENT_ID), options(30 * 86_400));
  return DEFAULT_STUDENT_ID;
}

export async function setOAuthState(state: string): Promise<void> {
  (await cookies()).set(OAUTH_COOKIE, signValue("oauth-state", state), options(600));
}

/** Reads and clears the state cookie: it is valid for one callback only. */
export async function takeOAuthState(): Promise<string | undefined> {
  const jar = await cookies();
  const value = verifyValue("oauth-state", jar.get(OAUTH_COOKIE)?.value);
  jar.delete(OAUTH_COOKIE);
  return value;
}
