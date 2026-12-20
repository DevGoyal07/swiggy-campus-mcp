type Json = Record<string, unknown>;

/** Finds the saved IIT Madras address. Its ID stays on the server and is never sent to the AI. */
export function findCampusAddressId(data: unknown): string | undefined {
  const list = (Array.isArray(data) ? data : ((data as { addresses?: unknown } | null)?.addresses ?? [])) as Json[];
  const campus = list.find((a) => typeof a.id === "string" && /\biit\b|taramani|tharamani/i.test(JSON.stringify(a)));
  return campus ? String(campus.id) : undefined;
}
