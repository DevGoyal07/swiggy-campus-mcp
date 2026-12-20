import { getFixtureStore, type FixtureStore } from "../mcp/fixture-store";
import { readToolData } from "../mcp/read-tool-data";
import { parseCartBill, PLACEHOLDER_CART_FEE_PAISE, type CartFee } from "./density-pricing";

/** The recorder saves one real cart bill under this key; it then replaces the placeholder automatically. */
export const FEE_EXAMPLE_KEY = "food/cart-fee-example";

const rupees = (paise: number) => `₹${paise % 100 ? (paise / 100).toFixed(2) : paise / 100}`;

export function getCartFee(fixtures: FixtureStore = getFixtureStore()): CartFee {
  const recorded = fixtures.byKey(FEE_EXAMPLE_KEY);
  const bill = recorded === undefined ? undefined : parseCartBill(readToolData(recorded).data);
  if (bill) {
    // Without this, the amount could be mistaken for a delivery fee.
    const note = bill.waivedDeliveryPaise && `${rupees(bill.feePaise)} is real Swiggy taxes and charges on one cart, on which Swiggy had waived the ${rupees(bill.waivedDeliveryPaise)} delivery.`;
    return { feePaise: bill.feePaise, source: "RECORDED", ...(note ? { note } : {}) };
  }
  return { feePaise: PLACEHOLDER_CART_FEE_PAISE, source: "PLACEHOLDER" };
}
