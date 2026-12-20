import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FEE_EXAMPLE_KEY, getCartFee } from "../src/lib/domain/cart-fee";
import { compareFees, getPerHeadFeePaise, parseCartBill, PLACEHOLDER_CART_FEE_PAISE, settleMember, splitCartFee, toPaise } from "../src/lib/domain/density-pricing";
import { FixtureStore } from "../src/lib/mcp/fixture-store";
import { readToolData } from "../src/lib/mcp/read-tool-data";
import { redact } from "../src/lib/security/redactor";

const foodCart = (pricing: object) => ({ data: { pricing }, addressId: "a1" });

describe("policy tiers", () => {
  it.each([[1, 4900], [2, 2500], [3, 1500], [4, 500], [8, 500]])("%i paid members pay %i paise each", (n, fee) => {
    expect(getPerHeadFeePaise(n)).toBe(fee);
  });

  it("refunds exactly Rs 44 of the Rs 49 hold at four members", () => {
    expect(settleMember(14500, 4)).toEqual({ holdPaise: 19400, settlePaise: 15000, refundPaise: 4400 });
  });

  it("always balances: hold = settle + refund", () => {
    for (let n = 1; n <= 8; n++) {
      for (const items of [1, 9999, 14500, 95000]) {
        const s = settleMember(items, n);
        expect(s.settlePaise + s.refundPaise).toBe(s.holdPaise);
      }
    }
  });
});

describe("campus subsidy", () => {
  it("shows the real fee per head, the Rs 5 price and the labelled gap", () => {
    expect(compareFees({ feePaise: 3893, source: "RECORDED" }, 4)).toEqual({
      realFeePerHeadPaise: 974, realFeeSource: "RECORDED", campusPricePaise: 500, subsidyPerHeadPaise: 474,
      subsidyLabel: "subsidized by batch commission + student ad/sampling revenue", subsidyIsModeled: true,
    });
  });

  it("claims no subsidy when the Campus price already covers the real fee", () => {
    expect(compareFees({ feePaise: 3893, source: "RECORDED" }, 2)).toMatchObject({ realFeePerHeadPaise: 1947, campusPricePaise: 2500, subsidyPerHeadPaise: 0, subsidyLabel: null });
  });

  it("accounts for the whole gap with the actual recorded fee", () => {
    const fee = getCartFee(new FixtureStore());
    const c = compareFees(fee, 4);
    expect(c.realFeeSource).toBe(fee.source);
    expect(c.campusPricePaise + c.subsidyPerHeadPaise).toBe(Math.max(c.realFeePerHeadPaise, 500));
  });
});

describe("real cart fee", () => {
  it("rounds up so the pool is never short", () => {
    expect(splitCartFee(5350, 4)).toBe(1338);
    expect(splitCartFee(5350, 4) * 4).toBeGreaterThanOrEqual(5350);
  });

  it("adds delivery to taxes and charges, even when a coupon lowers the total", () => {
    const bill = { item_total: 400, delivery_charge: 31, taxes_and_charges: 22.5 };
    expect(parseCartBill(foodCart({ ...bill, to_pay: 453.5 }))).toEqual({ itemTotalPaise: 40000, feePaise: 5350, toPayPaise: 45350 });
    expect(parseCartBill(foodCart({ ...bill, to_pay: 353.5 }))?.feePaise).toBe(5350);
  });

  it("says so when Swiggy waived the delivery, and only then", () => {
    const bill = { item_total: 145, taxes_and_charges: 38.93, delivery_charge_strikeoff: 60, to_pay: 184 };
    expect(parseCartBill(foodCart({ ...bill, delivery_charge: 0 }))).toMatchObject({ feePaise: 3893, waivedDeliveryPaise: 6000 });
    expect(parseCartBill(foodCart({ ...bill, delivery_charge: 30 }))).not.toHaveProperty("waivedDeliveryPaise");
  });

  it("describes the recorded charges the same way on screen, in the README and in the runbook", () => {
    const fee = getCartFee(new FixtureStore());
    if (!fee.note) return; // A cart with paid delivery needs no explanation.
    const perHead = compareFees(fee, 4);
    const [amount, ...rest] = fee.note.split(" is ");
    const rupees = (paise: number) => `₹${(paise / 100).toFixed(2)}`;
    for (const name of ["README.md", "DEMO_RUNBOOK.md"]) {
      const doc = readFileSync(name, "utf8");
      const what = rest.join(" is ").replace(/\.$/, "");
      expect(doc, name).toContain(`| **${amount}** | ${what[0]!.toUpperCase()}${what.slice(1)} |`);
      expect(doc, name).toContain(`| **${rupees(perHead.realFeePerHeadPaise)}** | That ${amount} split four ways |`);
      expect(doc, name).toContain(`| **${rupees(perHead.subsidyPerHeadPaise)}** | The modeled subsidy each: ${rupees(perHead.realFeePerHeadPaise)} less the ₹5 campus price |`);
    }
  });

  it("reads an Instamart bill", () => {
    expect(parseCartBill({ billBreakdown: { lineItems: [{ label: "Item Total", value: "₹150" }, { label: "Delivery Fee", value: "30" }], toPay: { label: "To Pay", value: "₹192.00" } } }))
      .toEqual({ itemTotalPaise: 15000, feePaise: 4200, toPayPaise: 19200 });
  });

  it("gives the same answer after redaction", () => {
    const cart = foodCart({ item_total: 400, delivery_charge: 31, taxes_and_charges: 22.5, to_pay: 453.5 });
    expect(parseCartBill(redact(cart))).toEqual(parseCartBill(cart));
  });

  it("rejects empty or unreadable carts", () => {
    expect([parseCartBill(null), parseCartBill({}), parseCartBill({ data: null }), parseCartBill(foodCart({ item_total: 0, to_pay: 0 }))]).toEqual(Array(4).fill(undefined));
    expect([toPaise("₹1,021.50"), toPaise("free"), toPaise(null)]).toEqual([102150, undefined, undefined]);
  });

  it("uses the recorded Swiggy fee when there is one, otherwise a labelled placeholder", () => {
    const store = new FixtureStore();
    const recorded = store.byKey(FEE_EXAMPLE_KEY);
    if (recorded === undefined) {
      expect(getCartFee(store)).toEqual({ feePaise: PLACEHOLDER_CART_FEE_PAISE, source: "PLACEHOLDER" });
    } else {
      const bill = parseCartBill(readToolData(recorded).data);
      expect(bill).toBeDefined();
      expect(getCartFee(store)).toMatchObject({ feePaise: bill!.feePaise, source: "RECORDED" });
    }
  });
});
