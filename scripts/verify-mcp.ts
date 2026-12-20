/** Compares Swiggy's live tools with the recorded catalog and reports any drift. */
import { existsSync, readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { connect, FIXTURES, getSession, listAllTools, loadEnv, SERVERS, type ServerName } from "./lib/swiggy";

async function main(): Promise<void> {
  if (!existsSync(FIXTURES)) throw new Error("No fixtures yet. Run: npm run fixtures:record");
  const recorded = JSON.parse(readFileSync(FIXTURES, "utf8")) as {
    catalog: Partial<Record<ServerName, { name: string; inputSchema: unknown }[]>>;
  };
  loadEnv();
  const session = await getSession();
  let drift = false;
  for (const server of SERVERS) {
    const client = await connect(server, session);
    try {
      const live = new Map((await listAllTools(client)).map((t) => [t.name, t.inputSchema as unknown]));
      const saved = new Map((recorded.catalog[server] ?? []).map((t) => [t.name, t.inputSchema]));
      const added = [...live.keys()].filter((name) => !saved.has(name));
      const removed = [...saved.keys()].filter((name) => !live.has(name));
      // Round-trip through JSON so undefined values do not count as changes.
      const changed = [...live].filter(([name, schema]) => saved.has(name) && !isDeepStrictEqual(JSON.parse(JSON.stringify(schema)), saved.get(name))).map(([name]) => name);
      const same = !added.length && !removed.length && !changed.length;
      drift ||= !same;
      console.log(`${server}: ${live.size} tools, ${same ? "matches fixtures" : `added [${added}] removed [${removed}] changed [${changed}]`}`);
    } finally {
      await client.close();
    }
  }
  if (drift) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(`Verify failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
