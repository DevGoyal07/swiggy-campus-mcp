/** Held from every member at lock; the unused part is refunded at settlement. */
export const WORST_CASE_FEE_PAISE = 4900;
/** Made up. Used only until a real cart's charges are recorded, and always labelled PLACEHOLDER. */
export const PLACEHOLDER_CART_FEE_PAISE = 6000;

export type FeeSource = "LIVE" | "RECORDED" | "PLACEHOLDER";
export interface CartFee {
  feePaise: number;
  source: FeeSource;
  /** What the amount is made of, in plain words, when that is not obvious. */
  note?: string;
}

/** Swiggy Campus policy tiers: Rs 49, 25, 15, then 5 per head for four or more. */
export function getPerHeadFeePaise(paidCount: number): number {
  if (paidCount >= 4) return 500;
  if (paidCount === 3) return 1500;
  if (paidCount === 2) return 2500;
  return WORST_CASE_FEE_PAISE;
}

/** Real cart charges shared equally, rounded up so the pool is never short. */
export const splitCartFee = (cartFeePaise: number, paidCount: number): number => Math.ceil(cartFeePaise / Math.max(1, paidCount));

export const SUBSIDY_LABEL = "subsidized by batch commission + student ad/sampling revenue";

/**
 * The two numbers shown side by side. Batching only explains Swiggy's real charges per
 * head; anything below that is a modeled subsidy and must be labelled as one.
 */
export function compareFees(cartFee: CartFee, paidCount: number) {
  const realFeePerHeadPaise = splitCartFee(cartFee.feePaise, paidCount);
  const campusPricePaise = getPerHeadFeePaise(paidCount);
  const subsidyPerHeadPaise = Math.max(0, realFeePerHeadPaise - campusPricePaise);
  return {
    realFeePerHeadPaise,
    realFeeSource: cartFee.source,
    campusPricePaise,
    subsidyPerHeadPaise,
    subsidyLabel: subsidyPerHeadPaise > 0 ? SUBSIDY_LABEL : null,
    subsidyIsModeled: true as const,
  };
}

/** One member's complete money trail. Always: hold = settle + refund. */
export function settleMember(itemsPaise: number, paidCount: number): { holdPaise: number; settlePaise: number; refundPaise: number } {
  const feePaise = getPerHeadFeePaise(paidCount);
  return {
    holdPaise: itemsPaise + WORST_CASE_FEE_PAISE,
    settlePaise: itemsPaise + feePaise,
    refundPaise: WORST_CASE_FEE_PAISE - feePaise,
  };
}

/**
 * Who owes what, from the same rule that settles the ledger. Each person owes their own
 * dishes plus an equal pool fee. What the fees do not cover of the final bill is the modeled subsidy.
 */
export function splitPool(people: readonly { studentId: string; foodPaise: number }[], cartFeePaise: number) {
  const feePaise = getPerHeadFeePaise(people.length);
  const shares = people.map(({ studentId, foodPaise }) => {
    const { settlePaise, refundPaise } = settleMember(foodPaise, people.length);
    return { studentId, foodPaise, feePaise, owesPaise: settlePaise, backPaise: refundPaise };
  });
  const total = (of: (s: (typeof shares)[number]) => number) => shares.reduce((sum, s) => sum + of(s), 0);
  const feesPaise = total((s) => s.feePaise);
  return { shares, foodPaise: total((s) => s.foodPaise), feesPaise, owedPaise: total((s) => s.owesPaise), subsidyPaise: people.length ? Math.max(0, cartFeePaise - feesPaise) : 0 };
}

/** Rupees as a number or text such as "₹1,021.50" to integer paise. */
export function toPaise(value: unknown): number | undefined {
  const text = typeof value === "number" ? String(value) : typeof value === "string" ? value.replace(/[₹,\s]|Rs\.?/gi, "") : "";
  return /^-?\d+(\.\d+)?$/.test(text) ? Math.round(Number(text) * 100) : undefined;
}

export interface CartBill {
  itemTotalPaise: number;
  feePaise: number;
  toPayPaise: number;
  /** The delivery charge Swiggy crossed out, when it charged nothing for delivery. */
  waivedDeliveryPaise?: number;
}

type Json = Record<string, unknown>;
const record = (value: unknown): Json | undefined => (typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Json) : undefined);

/** Reads the bill from a Food or Instamart cart. Undefined means it was empty or unrecognised. */
export function parseCartBill(cart: unknown): CartBill | undefined {
  const root = record(cart);
  const body = record(root?.data) ?? root;

  const pricing = record(body?.pricing);
  if (pricing) {
    const itemTotalPaise = toPaise(pricing.item_total);
    const toPayPaise = toPaise(pricing.to_pay);
    if (!itemTotalPaise || !toPayPaise) return undefined;
    const delivery = toPaise(pricing.delivery_charge);
    const charges = toPaise(pricing.taxes_and_charges);
    // Prefer the listed charges: a coupon would make (to pay - items) too low.
    const feePaise = delivery !== undefined && charges !== undefined ? delivery + charges : Math.max(0, toPayPaise - itemTotalPaise);
    const waived = delivery === 0 ? toPaise(pricing.delivery_charge_strikeoff) : undefined;
    return { itemTotalPaise, feePaise, toPayPaise, ...(waived ? { waivedDeliveryPaise: waived } : {}) };
  }

  const breakdown = record(body?.billBreakdown);
  const lines = Array.isArray(breakdown?.lineItems) ? breakdown.lineItems.map(record) : [];
  const itemTotalPaise = toPaise(lines.find((line) => /item.*total/i.test(String(line?.label)))?.value);
  const toPayPaise = toPaise(record(breakdown?.toPay)?.value);
  return itemTotalPaise && toPayPaise ? { itemTotalPaise, feePaise: Math.max(0, toPayPaise - itemTotalPaise), toPayPaise } : undefined;
}
