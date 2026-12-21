import { z } from "zod";
import { DomainError } from "./domain/errors";
import { isPublicDemo } from "./runtime/public-demo";
import { inVisitorCampus } from "./runtime/visitor";

export const APP_ORIGIN = "http://localhost:3000";
/** Only the SKU and quantity are accepted; prices always come from Swiggy data. */
export const WantedItems = z.array(z.object({ skuId: z.string().min(1).max(64), qty: z.number().int().min(1).max(10) })).min(1).max(20);

export interface PoolRoute {
  params: Promise<{ poolId: string }>;
}

/** The address the browser used. Behind the host's proxy the forwarded headers carry it. */
function ownOrigin(request: Request): string {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? new URL(request.url).protocol.replace(":", "");
  return `${proto}://${host}`;
}

/** Blocks other websites from sending state-changing requests. The hosted demo also accepts its own public address. */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (origin === APP_ORIGIN || (isPublicDemo() && origin !== null && origin === ownOrigin(request))) return;
  throw new DomainError("BAD_ORIGIN", "Request origin is not allowed.", 403);
}

export async function parseBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const body: unknown = await request.json().catch(() => {
    throw new DomainError("INVALID_JSON", "Request body must be valid JSON.");
  });
  return schema.parse(body);
}

export const handle = (work: () => Response | Promise<Response>): Promise<Response> => inVisitorCampus(() => answer(work));

async function answer(work: () => Response | Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof DomainError) {
      return Response.json({ error: { code: error.code, message: error.message } }, { status: error.httpStatus });
    }
    if (error instanceof z.ZodError) {
      return Response.json({ error: { code: "INVALID_REQUEST", message: z.prettifyError(error) } }, { status: 400 });
    }
    console.error(error);
    return Response.json({ error: { code: "INTERNAL", message: "Something went wrong." } }, { status: 500 });
  }
}
