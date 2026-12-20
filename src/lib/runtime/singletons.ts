const holder = globalThis as typeof globalThis & { __swiggyCampus?: Map<string, unknown> };

/** One instance per process, surviving Next.js hot reloads and separate route bundles. */
export function singleton<T>(key: string, create: () => T): T {
  const registry = (holder.__swiggyCampus ??= new Map());
  if (!registry.has(key)) registry.set(key, create());
  return registry.get(key) as T;
}
