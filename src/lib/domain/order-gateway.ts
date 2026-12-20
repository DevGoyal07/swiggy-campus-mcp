import { findCampusAddressId } from "../mcp/campus-address";
import type { McpManager, ToolCallResult } from "../mcp/client-manager";
import type { McpServer } from "../mcp/servers";
import { getCartFee } from "./cart-fee";
import { parseCartBill, type CartFee } from "./density-pricing";
import { DomainError } from "./errors";
import type { Member, Pool } from "./pool-engine";

export interface Quote extends CartFee {
  toPayPaise: number;
  /** Details the gateway needs again when placing the order. */
  ref?: unknown;
}
export type Placement = { outcome: "PLACED"; orderId: string } | { outcome: "NOT_PLACED" | "UNKNOWN"; reason: string };

export interface OrderGateway {
  readonly simulated: boolean;
  /** Must run before any money is settled. Throws if the order should not go ahead. */
  quote(pool: Pool, members: readonly Member[]): Promise<Quote>;
  place(pool: Pool, quote: Quote): Promise<Placement>;
}

const basketOf = (members: readonly Member[]) => members.reduce((sum, m) => sum + m.itemsSubtotalPaise, 0);

/** Default. Makes no Swiggy calls at all, so it cannot change a cart or place an order. */
export class SimulatedGateway implements OrderGateway {
  readonly simulated = true;
  constructor(private readonly cartFee: () => CartFee = getCartFee) {}

  async quote(_pool: Pool, members: readonly Member[]): Promise<Quote> {
    const fee = this.cartFee();
    return { ...fee, toPayPaise: basketOf(members) + fee.feePaise };
  }
  async place(pool: Pool): Promise<Placement> {
    return { outcome: "PLACED", orderId: `SIM-${pool.idempotencyKey.slice(0, 8).toUpperCase()}` };
  }
}

type Json = Record<string, unknown>;
interface RealRef {
  addressId: string;
  ordersBefore: string[];
}

function orderIds(node: unknown): string[] {
  if (Array.isArray(node)) return node.flatMap(orderIds);
  if (typeof node !== "object" || node === null) return [];
  return Object.entries(node as Json).flatMap(([key, value]) =>
    /^order_?id$/i.test(key) && (typeof value === "string" || typeof value === "number") ? [String(value)] : orderIds(value),
  );
}

/**
 * Places a REAL cash-on-delivery order that cannot be cancelled. Only reachable
 * when realOrdersEnabled() is true, and the MCP manager checks that again.
 * It replaces whatever is in the account's Swiggy cart.
 */
export class SwiggyGateway implements OrderGateway {
  readonly simulated = false;
  constructor(
    private readonly mcp: Pick<McpManager, "callTool">,
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((done) => setTimeout(done, ms)),
  ) {}

  /** A recording is never good enough for a decision about real money. */
  private async live(server: McpServer, tool: string, args: Json = {}): Promise<unknown> {
    const result = await this.mcp.callTool(server, tool, args);
    if (!result.ok || result.status !== "OK") throw new DomainError("SWIGGY_UNAVAILABLE", "Swiggy could not confirm the cart, so nothing was ordered.", 502);
    return result.data;
  }

  private activeOrders(pool: Pool, addressId: string): Promise<unknown> {
    return pool.vertical === "FOOD" ? this.live("food", "get_food_orders", { addressId, activeOnly: true }) : this.live("im", "get_orders", { activeOnly: true });
  }

  async quote(pool: Pool, members: readonly Member[]): Promise<Quote> {
    const addressId = findCampusAddressId(await this.live("food", "get_addresses"));
    if (!addressId) throw new DomainError("NO_CAMPUS_ADDRESS", "Add an IIT Madras address to the Swiggy account first.", 409);
    const ordersBefore = orderIds(await this.activeOrders(pool, addressId));

    const items = new Map<string, { skuId: string; spinId?: string; qty: number }>();
    for (const item of members.flatMap((m) => m.items)) {
      const line = items.get(item.skuId) ?? { skuId: item.skuId, spinId: item.spinId, qty: 0 };
      items.set(item.skuId, { ...line, qty: line.qty + item.qty });
    }
    const lines = [...items.values()];
    let cart: unknown;
    if (pool.vertical === "FOOD") {
      await this.live("food", "update_food_cart", {
        addressId, restaurantId: pool.merchantId, restaurantName: pool.merchantName,
        cartItems: lines.map((l) => ({ menu_item_id: l.skuId, quantity: l.qty })),
      });
      cart = await this.live("food", "get_food_cart", { addressId, restaurantName: pool.merchantName });
    } else {
      await this.live("im", "update_cart", { selectedAddressId: addressId, items: lines.map((l) => ({ spinId: l.spinId, skuId: l.skuId, quantity: l.qty })) });
      cart = await this.live("im", "get_cart");
    }
    const bill = parseCartBill(cart);
    if (!bill) throw new DomainError("CART_UNREADABLE", "Swiggy's cart total could not be read, so nothing was ordered.", 502);
    if (bill.itemTotalPaise !== basketOf(members)) throw new DomainError("PRICE_CHANGED", "Swiggy's prices changed since people paid, so nothing was ordered.", 409);
    return { feePaise: bill.feePaise, toPayPaise: bill.toPayPaise, source: "LIVE", ref: { addressId, ordersBefore } satisfies RealRef };
  }

  async place(pool: Pool, quote: Quote): Promise<Placement> {
    const { addressId, ordersBefore } = quote.ref as RealRef;
    const args = { addressId, paymentMethod: "Cash" };
    // Sent once. Swiggy does not de-duplicate orders, so this must never be retried.
    const result: ToolCallResult = pool.vertical === "FOOD" ? await this.mcp.callTool("food", "place_food_order", args) : await this.mcp.callTool("im", "checkout", args);
    const placedId = result.ok ? orderIds(result.data)[0] : undefined;
    if (placedId) return { outcome: "PLACED", orderId: placedId };
    // A 4xx means Swiggy refused the request. Anything else might still have created an order.
    if (result.httpStatus && result.httpStatus >= 400 && result.httpStatus < 500) return { outcome: "NOT_PLACED", reason: result.error ?? "Swiggy refused the order" };
    await this.sleep(3_000);
    try {
      const created = orderIds(await this.activeOrders(pool, addressId)).find((id) => !ordersBefore.includes(id));
      if (created) return { outcome: "PLACED", orderId: created };
      return result.ok ? { outcome: "UNKNOWN", reason: "Swiggy accepted the order but gave no order ID" } : { outcome: "NOT_PLACED", reason: result.error ?? "Swiggy did not create the order" };
    } catch {
      return { outcome: "UNKNOWN", reason: "Swiggy did not say whether the order was created" };
    }
  }
}
