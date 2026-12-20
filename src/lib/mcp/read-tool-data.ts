export interface ToolData {
  ok: boolean;
  data: unknown;
  error?: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function errorText(value: unknown): string {
  if (typeof value === "string") return value;
  if (isRecord(value) && typeof value.message === "string") return value.message;
  return value === undefined ? "Tool call failed" : JSON.stringify(value);
}

/** structuredContent -> JSON in content[].text -> unwrap { success, data, error }. */
export function readToolData(rawResult: unknown): ToolData {
  if (!isRecord(rawResult)) return { ok: false, data: null, error: "Malformed tool result" };

  let payload: unknown = rawResult.structuredContent;
  if (payload === undefined || payload === null) {
    const blocks = Array.isArray(rawResult.content) ? rawResult.content : [];
    const text = blocks.find((block) => isRecord(block) && typeof block.text === "string")?.text as string | undefined;
    if (text === undefined) return { ok: false, data: null, error: "Tool result has no readable content" };
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }

  if (rawResult.isError === true) {
    const detail = isRecord(payload) ? (payload.error ?? payload.message ?? payload) : payload;
    return { ok: false, data: null, error: errorText(detail) };
  }
  if (isRecord(payload) && typeof payload.success === "boolean") {
    return payload.success
      ? { ok: true, data: payload.data ?? null }
      : { ok: false, data: payload.data ?? null, error: errorText(payload.error ?? payload.message) };
  }
  return { ok: true, data: payload };
}
