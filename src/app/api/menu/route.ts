import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../../lib/db";
import { students } from "../../../lib/db/schema";
import { assertMate } from "../../../lib/domain/invites";
import { getItemCatalog } from "../../../lib/domain/item-catalog";
import { handle } from "../../../lib/http";
import { getSessionStudentId } from "../../../lib/security/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Query = z.object({ merchantId: z.string().min(1).max(64), mateId: z.string().min(1).max(64).optional() });

/** Dishes already looked up at this restaurant that suit the student's diet. Makes no Swiggy call. */
export const GET = (request: Request) =>
  handle(async () => {
    const { merchantId, mateId } = Query.parse(Object.fromEntries(new URL(request.url).searchParams));
    const db = getDb();
    const me = await getSessionStudentId();
    if (mateId) assertMate(db, me, mateId);
    const student = db.select().from(students).where(eq(students.id, mateId ?? me)).get();
    const dishes = student ? getItemCatalog().menuFor(student.dietaryPref, "FOOD", merchantId) : [];
    return Response.json({ dishes: dishes.map(({ skuId, name, pricePaise, isVeg }) => ({ skuId, name, pricePaise, isVeg })) });
  });
