import { NextResponse, type NextRequest } from "next/server";

// Kept in step with src/lib/runtime/public-demo.ts, which the edge runtime cannot import (it uses node:async_hooks).
const SANDBOX_COOKIE = "sc_demo";
const SANDBOX_HEADER = "x-demo-sandbox";

/**
 * Gives each visitor an id for their own campus in the hosted demo. It is set on the page, before any API call,
 * so the page's first requests all find the same campus. On a local run the id is set too but never read.
 */
export function middleware(request: NextRequest): NextResponse {
  if (/^[0-9a-f-]{36}$/.test(request.cookies.get(SANDBOX_COOKIE)?.value ?? "")) return NextResponse.next();
  const id = crypto.randomUUID();
  const headers = new Headers(request.headers);
  headers.set(SANDBOX_HEADER, id);
  const response = NextResponse.next({ request: { headers } });
  response.cookies.set(SANDBOX_COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 86_400 });
  return response;
}

export const config = {
  matcher: ["/((?!_next/|city/|favicon).*)"],
};
