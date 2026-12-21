import { AsyncLocalStorage } from "node:async_hooks";

/**
 * The hosted demo (scripts/serve.mjs) sets PUBLIC_DEMO=true. It always replays recordings, never contacts Swiggy
 * or Gemini, and gives every visitor a private copy of the campus, so one judge's pool never changes another's.
 */
export const isPublicDemo = (): boolean => process.env.PUBLIC_DEMO === "true";

export const SANDBOX_COOKIE = "sc_demo";
/** The middleware puts a new visitor's id here as well, so their very first request already has it. */
export const SANDBOX_HEADER = "x-demo-sandbox";
export const isSandboxId = (id: string | undefined | null): id is string => !!id && /^[0-9a-f-]{36}$/.test(id);

const holder = globalThis as typeof globalThis & {
  __swiggyCampusSandbox?: AsyncLocalStorage<string>;
  __swiggyCampusSandboxSeen?: Map<string, number>;
};
const storage = (holder.__swiggyCampusSandbox ??= new AsyncLocalStorage<string>());
/** When each private campus was last used. */
const lastUsed = (holder.__swiggyCampusSandboxSeen ??= new Map());

export const currentSandbox = (): string | undefined => storage.getStore();

/** Background work passes touch: false, so it never keeps an idle campus alive. */
export function runInSandbox<T>(id: string, work: () => T, { touch = true } = {}): T {
  if (touch) {
    lastUsed.delete(id); // Re-inserted, so the map stays in least-recently-used order.
    lastUsed.set(id, Date.now());
  }
  return storage.run(id, work);
}

export const sandboxIds = (): string[] => [...lastUsed.keys()];

/** Private campuses idle this long are dropped; a returning visitor starts again from the seeded campus. */
export const IDLE_MS = 45 * 60_000;
/** At most this many are kept in memory; the least recently used goes first. */
export const MAX_SANDBOXES = 200;

/** Ids to drop now. The caller frees what each one holds. */
export function expiredSandboxes(now = Date.now()): string[] {
  const ids = [...lastUsed.keys()];
  const excess = Math.max(0, ids.length - MAX_SANDBOXES);
  const out = ids.filter((id, i) => i < excess || now - lastUsed.get(id)! > IDLE_MS);
  for (const id of out) lastUsed.delete(id);
  return out;
}
