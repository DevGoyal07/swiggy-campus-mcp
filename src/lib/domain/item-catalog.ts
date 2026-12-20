import type { PoolItem } from "../db/schema";
import { getFixtureStore, type FixtureStore } from "../mcp/fixture-store";
import { readToolData } from "../mcp/read-tool-data";
import type { McpServer } from "../mcp/servers";
import { singleton } from "../runtime/singletons";
import { toPaise } from "./density-pricing";
import { DomainError } from "./errors";

export type Vertical = "FOOD" | "INSTAMART";
export interface CatalogItem {
  vertical: Vertical;
  merchantId: string;
  skuId: string;
  spinId?: string;
  name: string;
  pricePaise: number;
  isVeg: boolean;
  inStock: boolean;
  /** Needs a size or add-on choice, which pools do not support yet. */
  configurable: boolean;
}

type Json = Record<string, unknown>;
const list = (value: unknown): Json[] => (Array.isArray(value) ? (value as Json[]) : []);
const keyOf = (vertical: Vertical, merchantId: string, skuId: string) => JSON.stringify([vertical, vertical === "FOOD" ? merchantId : "", skuId]);

/** Swiggy sends VEG_CLASSIFIER_INVALID when it does not know. Unknown must never count as vegetarian. */
const labelledVeg = (label: unknown): boolean => typeof label === "string" && /veg/i.test(label) && !/non|invalid|unknown|unspecified/i.test(label);

/** Strict: anything not positively known to suit the diet is left out. */
export const suitsDiet = (item: Pick<CatalogItem, "isVeg" | "name">, diet: "VEG" | "NON_VEG" | "EGGETARIAN"): boolean =>
  diet === "NON_VEG" || item.isVeg || (diet === "EGGETARIAN" && /\begg\b/i.test(item.name) && !/chicken|mutton|fish|prawn|beef/i.test(item.name));

export function extractItems(server: McpServer, tool: string, data: unknown): CatalogItem[] {
  const body = (data ?? {}) as Json;
  if (server === "food" && tool === "search_menu") {
    return list(body.items).flatMap((item) => {
      const pricePaise = toPaise(item.price);
      if (!item.menu_item_id || !item.restaurant_id || !pricePaise) return [];
      return [{
        vertical: "FOOD" as const, merchantId: String(item.restaurant_id), skuId: String(item.menu_item_id), name: String(item.name), pricePaise,
        isVeg: item.isVeg === true, inStock: Boolean(item.inStock),
        configurable: Boolean(item.hasVariants) || list(item.addons).some((group) => Number(group.minAddons) > 0),
      }];
    });
  }
  if (server === "im" && tool === "search_products") {
    return list(body.products).flatMap((product) =>
      list(product.variations).flatMap((v) => {
        const pricePaise = toPaise((v.price as Json | undefined)?.offerPrice);
        if (!v.skuId || !v.spinId || !pricePaise) return [];
        return [{
          vertical: "INSTAMART" as const, merchantId: "", skuId: String(v.skuId), spinId: String(v.spinId),
          name: [v.displayName ?? product.displayName, v.quantityDescription].filter(Boolean).join(", "), pricePaise,
          isVeg: labelledVeg(v.vegClassifier), inStock: v.isInStockAndAvailable === true, configurable: false,
        }];
      }),
    );
  }
  return [];
}

/** The only source of item prices. Values sent by the browser are never trusted. */
export class ItemCatalog {
  private readonly seen = new Map<string, CatalogItem>();

  constructor(private readonly fixtures: FixtureStore) {}

  remember(server: McpServer, tool: string, data: unknown): void {
    for (const item of extractItems(server, tool, data)) {
      const key = keyOf(item.vertical, item.merchantId, item.skuId);
      this.seen.delete(key); // Re-insert so the oldest entries are dropped first.
      this.seen.set(key, item);
    }
    for (const key of this.seen.keys()) {
      if (this.seen.size <= 5_000) break;
      this.seen.delete(key);
    }
  }

  items(vertical: Vertical, merchantId: string): CatalogItem[] {
    const merged = new Map<string, CatalogItem>();
    const add = (item: CatalogItem) => {
      if (item.vertical === vertical && (vertical === "INSTAMART" || item.merchantId === merchantId)) merged.set(item.skuId, item);
    };
    for (const f of this.fixtures.all()) extractItems(f.server, f.tool, readToolData(f.result).data).forEach(add);
    this.seen.forEach(add); // Live results win over recordings.
    return [...merged.values()];
  }

  /** Turns { skuId, qty } into priced items. */
  price(vertical: Vertical, merchantId: string, wanted: readonly { skuId: string; qty: number }[]): PoolItem[] {
    const known = new Map(this.items(vertical, merchantId).map((item) => [item.skuId, item]));
    const quantities = new Map<string, number>();
    for (const { skuId, qty } of wanted) quantities.set(skuId, (quantities.get(skuId) ?? 0) + qty);
    return [...quantities].map(([skuId, qty]) => {
      const item = known.get(skuId);
      if (!item) throw new DomainError("UNKNOWN_ITEM", "That item is not on this merchant's menu. Search again.");
      if (!item.inStock) throw new DomainError("OUT_OF_STOCK", `${item.name} is out of stock.`, 409);
      if (item.configurable) throw new DomainError("NEEDS_OPTIONS", `${item.name} needs a size or option, which pools do not support yet.`);
      return toPoolItem(item, qty);
    });
  }

  /** Everything at this merchant that can be added as it is and suits the diet. */
  menuFor(diet: "VEG" | "NON_VEG" | "EGGETARIAN", vertical: Vertical, merchantId: string): CatalogItem[] {
    return this.items(vertical, merchantId).filter((i) => i.inStock && !i.configurable && suitsDiet(i, diet));
  }

  /** A plausible order for a simulated mate: diet is strict, usual budget is preferred. */
  suggestFor(mate: { dietaryPref: "VEG" | "NON_VEG" | "EGGETARIAN"; budgetDefaultPaise: number }, vertical: Vertical, merchantId: string): PoolItem | undefined {
    const fits = this.menuFor(mate.dietaryPref, vertical, merchantId);
    const choice = fits.find((i) => i.pricePaise <= mate.budgetDefaultPaise) ?? [...fits].sort((a, b) => a.pricePaise - b.pricePaise)[0];
    return choice && toPoolItem(choice, 1);
  }
}

const toPoolItem = (item: CatalogItem, qty: number): PoolItem => ({
  skuId: item.skuId, ...(item.spinId ? { spinId: item.spinId } : {}), name: item.name, qty, unitPricePaise: item.pricePaise, subtotalPaise: item.pricePaise * qty,
});

export const getItemCatalog = (): ItemCatalog => singleton("itemCatalog", () => new ItemCatalog(getFixtureStore()));
