import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readToolData } from "../src/lib/mcp/read-tool-data";
import { MCP_SERVERS, type McpServer } from "../src/lib/mcp/servers";
import { assertLlmAllowed, isLlmAllowed, isReadOnlyTool, sanitizeSchemaForGemini, toGeminiDeclarations } from "../src/lib/mcp/tool-adapter";
import { REDACTED, redact } from "../src/lib/security/redactor";

const { catalog } = JSON.parse(readFileSync("data/seed/mcp-fixtures.json", "utf8")) as {
  catalog: Record<McpServer, { name: string; description?: string; inputSchema: unknown }[]>;
};

describe("LLM allowlist", () => {
  it.each([
    ["food", "place_food_order"], ["food", "flush_food_cart"], ["food", "get_addresses"], ["food", "confirm_order"], ["im", "checkout"],
    ["im", "clear_cart"], ["im", "delete_address"], ["dineout", "book_table"], ["food", "a_tool_added_tomorrow"],
  ] as const)("blocks %s/%s", (server, tool) => {
    expect(isLlmAllowed(server, tool)).toBe(false);
    expect(() => assertLlmAllowed(server, tool)).toThrow(/may not call/);
  });

  it("offers only discovery tools from the real recorded catalog", () => {
    const offered = MCP_SERVERS.flatMap((s) => toGeminiDeclarations(s, catalog[s]).map((t) => `${s}/${t.name}`)).sort();
    expect(offered).toEqual([
      "dineout/get_available_slots", "dineout/get_restaurant_details", "dineout/search_restaurants_dineout",
      "food/get_restaurant_menu", "food/search_menu", "food/search_restaurants", "im/search_products",
    ]);
  });

  it("treats every state-changing tool in the real catalog as a mutation", () => {
    const mutations = [...new Set(MCP_SERVERS.flatMap((s) => catalog[s].map((t) => t.name)).filter((n) => !isReadOnlyTool(n)))];
    expect(mutations).toEqual(expect.arrayContaining([
      "place_food_order", "checkout", "book_table", "confirm_order", "update_food_cart", "update_cart", "flush_food_cart",
      "clear_cart", "create_cart", "create_address", "delete_address", "apply_food_coupon", "add_gift_pack_to_cart",
    ]));
  });
});

describe("Gemini schema sanitizer", () => {
  it("removes unsupported keywords and hides address and location inputs in real schemas", () => {
    const text = JSON.stringify(MCP_SERVERS.flatMap((s) => toGeminiDeclarations(s, catalog[s]).map((t) => t.parameters)));
    expect(text).not.toMatch(/"(\$schema|\$ref|additionalProperties|pattern|anyOf|oneOf|const|default)":/);
    expect(text).not.toMatch(/"(addressId|latitude|longitude)"/);
    expect(text).toContain('"query"');
  });

  it("handles nullable unions, refs and numeric enums", () => {
    const out = sanitizeSchemaForGemini({
      type: "object",
      $defs: { Id: { type: "string", pattern: "x" } },
      properties: { a: { anyOf: [{ type: "number" }, { type: "null" }] }, b: { $ref: "#/$defs/Id" }, c: { type: "number", enum: [0, 1] }, addressId: { type: "string" } },
      required: ["a", "addressId"],
    });
    expect(out).toEqual({
      type: "object",
      properties: { a: { type: "number", nullable: true }, b: { type: "string" }, c: { type: "number", description: "Allowed values: 0, 1." } },
      required: ["a"],
    });
  });
});

describe("response handling", () => {
  it("unwraps all three response formats", () => {
    const want = { ok: true, data: { x: 1 } };
    expect(readToolData({ structuredContent: { x: 1 } })).toEqual(want);
    expect(readToolData({ content: [{ type: "text", text: '{"x":1}' }] })).toEqual(want);
    expect(readToolData({ content: [{ type: "text", text: '{"success":true,"data":{"x":1}}' }] })).toEqual(want);
  });
  it("redacts personal data but keeps fees and latency", () => {
    expect(redact({ phone: "1", addressId: "2", platformFee: 3, latencyMs: 4 })).toEqual({ phone: REDACTED, addressId: REDACTED, platformFee: 3, latencyMs: 4 });
  });
});
