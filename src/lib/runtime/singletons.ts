import { currentSandbox } from "./public-demo";

const holder = globalThis as typeof globalThis & { __swiggyCampus?: Map<string, unknown> };
const registry = (): Map<string, unknown> => (holder.__swiggyCampus ??= new Map());

/** State that belongs to one campus. In the hosted demo each visitor has their own; read-only data stays shared. */
const PER_CAMPUS = new Set(["db", "mcpManager", "eventBus", "dispatchTokens", "dispatchInProgress", "pendingInvites"]);

/** One instance per process, surviving Next.js hot reloads and separate route bundles. */
export function singleton<T>(key: string, create: () => T): T {
  const sandbox = PER_CAMPUS.has(key) ? currentSandbox() : undefined;
  const id = sandbox ? `${key}@${sandbox}` : key;
  const map = registry();
  if (!map.has(id)) map.set(id, create());
  return map.get(id) as T;
}

/** True when this visitor's campus has been created, so background work never creates one. */
export const sandboxExists = (sandbox: string): boolean => registry().has(`db@${sandbox}`);

/** Frees one visitor's campus. */
export function dropSandbox(sandbox: string): void {
  const map = registry();
  for (const key of PER_CAMPUS) {
    const value = map.get(`${key}@${sandbox}`) as { sqlite?: { close(): void } } | undefined;
    try {
      value?.sqlite?.close();
    } catch {
      // Already closed.
    }
    map.delete(`${key}@${sandbox}`);
  }
}
