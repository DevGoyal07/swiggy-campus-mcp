export const REDACTED = "[REDACTED]";

const SENSITIVE_WORDS = new Set([
  "address", "addresses", "phone", "mobile", "email", "lat", "lng", "latitude", "longitude",
  "payment", "payments", "token", "tokens", "authorization", "cookie", "cookies",
]);

/** Splits a key into words so "platformFee" and "latencyMs" never match "lat". */
export function isSensitiveKey(key: string): boolean {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .some((word) => SENSITIVE_WORDS.has(word));
}

/** Catalog IDs can look like phone numbers; scrubbing them would break replayed carts. */
const isIdKey = (key: string): boolean => /(^|_)ids?$|Ids?$/.test(key);

function scrubText(text: string, knownValues: readonly string[], key: string): string {
  let out = text;
  for (const value of knownValues) out = out.split(value).join(REDACTED);
  out = out
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, REDACTED)
    .replace(/\bBearer\s+[\w.~+/=-]+/gi, `Bearer ${REDACTED}`);
  if (isIdKey(key) && /^\d+$/.test(out)) return out;
  return out.replace(/(?<![\w.])(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?![\w.])/g, REDACTED);
}

/** Personal strings in an address response that must also be scrubbed from later prose. */
export function collectPrivateValues(node: unknown, key = ""): string[] {
  if (typeof node === "string") {
    const value = node.trim();
    const personal = /name|flat|annotation|phone|mobile/i.test(key) && value.length >= 4;
    return personal || (value.length >= 8 && /[\d,]/.test(value)) ? [value] : [];
  }
  if (Array.isArray(node)) return node.flatMap((child) => collectPrivateValues(child, key));
  if (node && typeof node === "object") return Object.entries(node).flatMap(([k, child]) => collectPrivateValues(child, k));
  return [];
}

/**
 * Returns a redacted copy. `knownValues` are exact private strings (such as the
 * account's address lines) to remove wherever they appear, including in prose.
 * JSON embedded in strings (MCP `content[].text`) is redacted structurally.
 */
export function redact(value: unknown, knownValues: readonly string[] = []): unknown {
  const known = [...new Set(knownValues)].filter(Boolean).sort((a, b) => b.length - a.length);
  const walk = (node: unknown, parentKey = ""): unknown => {
    if (typeof node === "string") {
      const trimmed = node.trim();
      if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
        try {
          return JSON.stringify(walk(JSON.parse(trimmed)));
        } catch {
          // Not JSON; fall through to plain-text scrubbing.
        }
      }
      return scrubText(node, known, parentKey);
    }
    if (Array.isArray(node)) return node.map((child) => walk(child, parentKey));
    if (node && typeof node === "object") {
      return Object.fromEntries(
        Object.entries(node).map(([key, child]) => [key, isSensitiveKey(key) ? REDACTED : walk(child, key)]),
      );
    }
    return node;
  };
  return walk(value);
}
