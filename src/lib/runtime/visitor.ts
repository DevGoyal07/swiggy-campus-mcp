import { randomUUID } from "node:crypto";
import { currentSandbox, isPublicDemo, isSandboxId, runInSandbox, SANDBOX_COOKIE, SANDBOX_HEADER } from "./public-demo";

/** The visitor's id, set by src/middleware.ts. Without one a request gets a campus of its own that nothing returns to. */
async function visitorId(): Promise<string> {
  const { cookies, headers } = await import("next/headers");
  const fromCookie = (await cookies()).get(SANDBOX_COOKIE)?.value;
  if (isSandboxId(fromCookie)) return fromCookie;
  const fromHeader = (await headers()).get(SANDBOX_HEADER);
  return isSandboxId(fromHeader) ? fromHeader : randomUUID();
}

/** In the hosted demo, runs a request inside the visitor's own campus. Elsewhere it just runs it. */
export async function inVisitorCampus<T>(work: () => T | Promise<T>): Promise<T> {
  if (!isPublicDemo() || currentSandbox()) return work();
  const id = await visitorId();
  return runInSandbox(id, work);
}
