import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { singleton } from "../runtime/singletons";
import type { McpServer } from "./servers";

interface Fixture {
  key: string;
  server: McpServer;
  tool: string;
  args: Record<string, unknown>;
  recordedAt: string;
  result: unknown;
}
export interface CatalogTool {
  name: string;
  description?: string;
  inputSchema: unknown;
}
interface FixtureFile {
  catalog: Partial<Record<McpServer, CatalogTool[]>>;
  fixtures: Fixture[];
}

const ID_KEYS = ["restaurantId", "restaurantIdOfAddedItem"];
const FILLER = new Set(["the", "a", "an", "and", "of", "in", "near", "for"]);
const words = (value: unknown) => new Set((String(value).toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => !FILLER.has(w)));

/** 0 means "do not use": unrelated data must never be passed off as an answer. */
function queryScore(wanted: unknown, recorded: unknown): number {
  if (wanted === undefined && recorded === undefined) return 1;
  if (wanted === undefined || recorded === undefined) return 0;
  const a = words(wanted);
  const b = words(recorded);
  const shared = [...a].filter((w) => b.has(w)).length;
  return shared / Math.max(a.size, b.size, 1);
}

export class FixtureStore {
  private cache?: { mtimeMs: number; data: FixtureFile };

  constructor(private readonly file = resolve(process.cwd(), "data/seed/mcp-fixtures.json")) {}

  /** Reloads when the file changes, so newly recorded venues appear without a restart. */
  private read(): FixtureFile {
    if (!existsSync(this.file)) return { catalog: {}, fixtures: [] };
    const { mtimeMs } = statSync(this.file);
    if (this.cache?.mtimeMs !== mtimeMs) {
      this.cache = { mtimeMs, data: JSON.parse(readFileSync(this.file, "utf8")) as FixtureFile };
    }
    return this.cache.data;
  }

  catalog(server: McpServer): CatalogTool[] {
    return this.read().catalog[server] ?? [];
  }

  all(): readonly Fixture[] {
    return this.read().fixtures;
  }

  byKey(key: string): unknown {
    return this.read().fixtures.find((f) => f.key === key)?.result;
  }

  find(server: McpServer, tool: string, args: Record<string, unknown>): unknown {
    const matches = this.read()
      .fixtures.filter(
        (f) => f.server === server && f.tool === tool && ID_KEYS.every((key) => String(f.args[key] ?? "") === String(args[key] ?? "")),
      )
      .map((fixture) => ({ fixture, score: queryScore(args.query, fixture.args.query) }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score || b.fixture.recordedAt.localeCompare(a.fixture.recordedAt));
    return matches[0]?.fixture.result;
  }
}

export const getFixtureStore = (): FixtureStore => singleton("fixtureStore", () => new FixtureStore());
