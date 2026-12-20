import { isSensitiveKey } from "../security/redactor";
import type { McpServer } from "./servers";

/** Deny by default: only these may ever be offered to the LLM, and only if the live catalog has them. */
const LLM_ALLOWLIST: Record<McpServer, ReadonlySet<string>> = {
  food: new Set(["search_restaurants", "search_menu", "get_restaurant_menu"]),
  im: new Set(["search_products"]),
  dineout: new Set(["search_restaurants_dineout", "get_restaurant_details", "get_available_slots"]),
};
/** Second layer, in case the list above is ever edited carelessly. */
const NEVER_FOR_LLM = /(place|order|checkout|book|delete|flush|clear|pay|confirm|address)/i;

export const isLlmAllowed = (server: McpServer, tool: string): boolean => LLM_ALLOWLIST[server].has(tool) && !NEVER_FOR_LLM.test(tool);

export function assertLlmAllowed(server: McpServer, tool: string): void {
  if (!isLlmAllowed(server, tool)) throw new Error(`The AI may not call ${server}/${tool}.`);
}

/** Anything not recognisably a read is treated as a mutation: never retried, cached or replayed. */
export const isReadOnlyTool = (tool: string): boolean => /^(search|get|fetch|track|check|render|your_go_to)_/.test(tool);

/** Tools that can commit real money or a real booking. */
export const isOrderingTool = (tool: string): boolean => /^(place_|checkout|book_|confirm_)/.test(tool);

type Schema = Record<string, unknown>;
const isSchema = (value: unknown): value is Schema => typeof value === "object" && value !== null && !Array.isArray(value);
const KEEP = ["description", "minimum", "maximum", "minItems", "maxItems"] as const;

/** Converts JSON Schema to the OpenAPI subset Gemini accepts, and hides location/identity inputs. */
export function sanitizeSchemaForGemini(input: unknown, root: unknown = input, depth = 0): Schema {
  if (!isSchema(input) || depth > 12) return { type: "string" };

  if (typeof input.$ref === "string") {
    const target = input.$ref.startsWith("#/")
      ? input.$ref.slice(2).split("/").reduce<unknown>((node, part) => (isSchema(node) ? node[part] : undefined), root)
      : undefined;
    return sanitizeSchemaForGemini(target, root, depth + 1);
  }

  const union = input.anyOf ?? input.oneOf;
  if (Array.isArray(union)) {
    const variants = union.filter((v) => !(isSchema(v) && v.type === "null"));
    const chosen = sanitizeSchemaForGemini(variants[0], root, depth + 1);
    if (typeof input.description === "string") chosen.description = input.description;
    return variants.length < union.length ? { ...chosen, nullable: true } : chosen;
  }

  const out: Schema = {};
  const types = (Array.isArray(input.type) ? input.type : [input.type]).filter((t): t is string => typeof t === "string");
  out.type = types.find((t) => t !== "null") ?? (input.properties ? "object" : "string");
  if (types.includes("null")) out.nullable = true;
  for (const key of KEEP) if (input[key] !== undefined) out[key] = input[key];

  const options = Array.isArray(input.enum) ? input.enum : input.const !== undefined ? [input.const] : undefined;
  if (options) {
    if (out.type === "string") out.enum = options.map(String);
    else out.description = `${typeof out.description === "string" ? `${out.description} ` : ""}Allowed values: ${options.join(", ")}.`;
  }
  if (out.type === "array") out.items = sanitizeSchemaForGemini(input.items, root, depth + 1);
  if (out.type === "object") {
    const visible = Object.entries(isSchema(input.properties) ? input.properties : {}).filter(([key]) => !isSensitiveKey(key));
    out.properties = Object.fromEntries(visible.map(([key, child]) => [key, sanitizeSchemaForGemini(child, root, depth + 1)]));
    const names = new Set(visible.map(([key]) => key));
    const required = (Array.isArray(input.required) ? input.required : []).filter((key) => names.has(String(key)));
    if (required.length) out.required = required;
  }
  return out;
}

export function toGeminiDeclarations(server: McpServer, tools: readonly { name: string; description?: string; inputSchema: unknown }[]) {
  return tools
    .filter((tool) => isLlmAllowed(server, tool.name))
    .map((tool) => ({ name: tool.name, description: tool.description ?? "", parameters: sanitizeSchemaForGemini(tool.inputSchema) }));
}
