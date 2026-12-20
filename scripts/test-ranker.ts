/**
 * Makes exactly ONE live Gemini call to check ranking and validation end to end.
 * Swiggy data comes from recordings and the database is in memory.
 */
import { askConcierge, RankingSchema, type Ranker } from "../src/lib/agent/concierge";
import { GeminiRanker } from "../src/lib/agent/gemini-ranker";
import { openDatabase } from "../src/lib/db";
import { McpManager } from "../src/lib/mcp/client-manager";
import { EventBus } from "../src/lib/mcp/event-bus";
import { TokenStore } from "../src/lib/mcp/token-store";
import { loadEnv } from "./lib/swiggy";

async function main(): Promise<void> {
  loadEnv();
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set.");
  const { db, sqlite } = openDatabase(":memory:");
  const bus = new EventBus();
  const mcp = new McpManager({ db, bus, tokens: new TokenStore(db, bus), replayOnly: true });
  const gemini = new GeminiRanker(key, 30_000); // Longer than the app allows, to tell slow from blocked.
  let calls = 0;
  let inventedByGemini = 0;
  const ranker: Ranker = {
    async rank(request) {
      calls++;
      console.log(`Sending ${request.groups.map((g) => `${g.items.length} ${g.vertical} items`).join(" and ")} to ${gemini.model}`);
      console.log(`Fields sent per item: ${[...new Set(request.groups.flatMap((g) => g.items.flatMap((i) => Object.keys(i))))].join(", ")}`);
      const started = performance.now();
      const raw = await gemini.rank(request).catch((error: unknown) => {
        console.log(`Gemini error: ${(error instanceof Error ? error.message : String(error)).replaceAll(key, "[KEY]").slice(0, 400)}`);
        throw error;
      });
      const { picks } = RankingSchema.parse(raw);
      const known = new Set(request.groups.flatMap((g) => g.items.map((i) => i.skuId)));
      inventedByGemini = picks.filter((p) => !known.has(p.skuId)).length;
      console.log(`Gemini answered in ${Math.round(performance.now() - started)}ms; zod accepted ${picks.length} picks; ${inventedByGemini} invented`);
      // Add one fake ID to the real answer to prove that unknown items are removed.
      return { picks: [{ skuId: "invented-999", reason: "Injected by this test" }, ...picks.slice(0, 11)] };
    },
  };
  try {
    const result = await askConcierge({ db, mcp, ranker }, { studentId: "stu_arjun", message: "energy drink and lunch under ₹200" });
    console.log(`\n${result.reply}\nRanked by ${result.rankedBy}; dropped ${result.droppedPicks}`);
    for (const s of result.suggestions) {
      console.log(`${s.vertical} pool: ${s.pool?.merchantName ?? "none"}`);
      for (const p of s.picks) console.log(`  ₹${p.totalPaise / 100} ${p.name} (${p.merchantName}): ${p.reason}`);
    }
    const picks = result.suggestions.flatMap((s) => s.picks);
    const passed =
      calls === 1 && result.rankedBy === "GEMINI" && result.droppedPicks === inventedByGemini + 1 && result.suggestions.length === 2 &&
      result.suggestions.every((s) => s.pool) && picks.every((p) => p.skuId !== "invented-999" && p.totalPaise <= 20_000);
    console.log(passed ? "LIVE RANKING OK" : "LIVE RANKING FAILED");
    if (!passed) process.exitCode = 1;
  } finally {
    sqlite.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Unknown error");
  process.exitCode = 1;
});
