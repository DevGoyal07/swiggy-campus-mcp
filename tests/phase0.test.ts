import { describe, expect, it } from "vitest";
import { readToolData } from "../src/lib/mcp/read-tool-data";
import { decrypt, encrypt } from "../src/lib/security/crypto";
import { REDACTED, isSensitiveKey, redact } from "../src/lib/security/redactor";

describe("redactor", () => {
  it.each(["platformFee", "platform_fee", "latencyMs", "latency_ms", "flatDiscount", "template"])("keeps %s", (key) => {
    expect(isSensitiveKey(key)).toBe(false);
  });

  it.each(["addressId", "delivery_lat", "lng", "userLatitude", "phoneNumber", "paymentId", "access_token", "Authorization", "emailAddress"])(
    "redacts %s",
    (key) => expect(isSensitiveKey(key)).toBe(true),
  );

  it("redacts nested values and JSON inside MCP text blocks", () => {
    const result = redact({ content: [{ type: "text", text: JSON.stringify({ platformFee: 5, addressId: "a1" }) }] }) as {
      content: { text: string }[];
    };
    expect(JSON.parse(result.content[0]!.text)).toEqual({ platformFee: 5, addressId: REDACTED });
  });

  it("scrubs phones, emails and known address values from prose", () => {
    const out = redact("Deliver to Room 12 Test Block, call +91 98765 43210 or a.b@example.com", ["Room 12 Test Block"]);
    expect(out).toBe(`Deliver to ${REDACTED}, call ${REDACTED} or ${REDACTED}`);
  });

  it("keeps phone-like catalog IDs but not phone numbers in other fields", () => {
    expect(redact({ productId: "9876543210", note: "9876543210" })).toEqual({ productId: "9876543210", note: REDACTED });
  });

  it("leaves prices and ordinary names alone", () => {
    expect(redact({ name: "Pizza Dough", price: 24900, rating: "4.3" })).toEqual({ name: "Pizza Dough", price: 24900, rating: "4.3" });
  });
});

describe("readToolData", () => {
  it("prefers structuredContent", () => {
    expect(readToolData({ structuredContent: { a: 1 }, content: [{ type: "text", text: "ignored" }] })).toEqual({ ok: true, data: { a: 1 } });
  });
  it("parses JSON text", () => {
    expect(readToolData({ content: [{ type: "text", text: '{"a":1}' }] })).toEqual({ ok: true, data: { a: 1 } });
  });
  it("unwraps the success envelope", () => {
    expect(readToolData({ structuredContent: { success: true, data: [1] } })).toEqual({ ok: true, data: [1] });
    expect(readToolData({ structuredContent: { success: false, error: { message: "closed" } } })).toEqual({ ok: false, data: null, error: "closed" });
  });
  it("reports isError results as failures", () => {
    expect(readToolData({ isError: true, content: [{ type: "text", text: "boom" }] })).toEqual({ ok: false, data: null, error: "boom" });
  });
});

describe("crypto", () => {
  const key = "ab".repeat(32);
  it("round-trips and rejects tampering", () => {
    const sealed = encrypt("secret", key);
    expect(decrypt(sealed, key)).toBe("secret");
    const [iv, tag, body] = sealed.split(".") as [string, string, string];
    const flipped = Buffer.from(body, "base64url");
    flipped[0]! ^= 1;
    expect(() => decrypt([iv, tag, flipped.toString("base64url")].join("."), key)).toThrow();
  });
  it("rejects a weak key", () => expect(() => encrypt("x", "short")).toThrow(/64 hex/));
});
