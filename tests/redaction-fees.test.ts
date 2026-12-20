import { describe, expect, it } from "vitest";
import { redact, REDACTED } from "../src/lib/security/redactor";

/** Made-up values in the documented shapes of Swiggy's Food and Instamart carts. */
const foodCart = {
  data: {
    cart_id: "c1",
    restaurant: { id: "39754", name: "Zaitoon", area: "Adyar", deliverySubtitle: "Deliver to Room 99, Test Block" },
    items: [{ menu_item_id: "81433895", name: "Chicken Shawarma Roll", quantity: 1, final_price: 145 }],
    pricing: { item_total: 145, delivery_charge: 31, taxes_and_charges: 22.5, to_pay: 198.5, platform_fee: 12 },
  },
  addressId: "addr-1",
  platformFee: 12,
  latencyMs: 640,
  contactPhone: "9876543210",
  note: "Call +91 98765 43210 or someone@example.com",
};
const instamartCart = {
  cartTotalAmount: "198",
  billBreakdown: { lineItems: [{ label: "Delivery Partner Fee", value: "30" }, { label: "Platform Fee", value: "12" }], toPay: { label: "To Pay", value: "198" } },
  selectedAddressDetails: { name: "Test Person", mobile: "9876543210", flatNo: "99" },
};

describe("redaction before the live fee split", () => {
  it("keeps every fee, total and latency figure in a Food cart", () => {
    const out = redact(foodCart) as typeof foodCart;
    expect(out.data.pricing).toEqual(foodCart.data.pricing);
    expect(out.data.items).toEqual(foodCart.data.items);
    expect([out.platformFee, out.latencyMs]).toEqual([12, 640]);
  });

  it("keeps the Instamart bill breakdown", () => {
    const out = redact(instamartCart) as typeof instamartCart;
    expect(out.billBreakdown).toEqual(instamartCart.billBreakdown);
    expect(out.cartTotalAmount).toBe("198");
  });

  it("strips personal details from both carts", () => {
    const out = redact([foodCart, instamartCart], ["Room 99, Test Block"]);
    expect(JSON.stringify(out)).not.toMatch(/Room 99|98765|someone@|addr-1|Test Person|flatNo/);
    expect((out as [typeof foodCart, typeof instamartCart])[1].selectedAddressDetails).toBe(REDACTED);
  });
});
