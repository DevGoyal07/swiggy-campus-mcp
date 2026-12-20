import type { Scenario } from "../db/schema";
import type { Vertical } from "../domain/item-catalog";

export interface Route {
  /** Search terms to try in order, stopping at the first with something suitable. */
  searches: Partial<Record<Vertical, string[]>>;
  budgetPaise: number;
  vegOnly: boolean;
  noKettle: boolean;
}

const FOOD_TERMS: [string, RegExp][] = [
  ["biryani", /\bbir(?:i)?yani\b/], ["shawarma", /\bshawarmas?\b/], ["dosa", /\bdosai?s?\b/], ["pizza", /\bpizzas?\b/], ["burger", /\bburgers?\b/],
  ["paratha", /\bparath?as?\b/], ["idli", /\bidlis?\b/], ["fried rice", /\bfried rice\b/], ["waffle", /\bwaffles?\b/], ["thali", /\bthalis?\b/],
];
const INSTAMART_TERMS: [string, RegExp][] = [
  ["energy drink", /\benergy drinks?\b|\bred ?bull\b|\bmonster\b/], ["cold coffee", /\bcoffees?\b/],
  ["maggi", /\bmaggi\b|\binstant noodles\b|\bramen\b|\bkettle\b/], ["chips", /\bchips\b|\bsnacks?\b|\bmunchies\b/],
];
const MEAL = /\b(lunch|dinner|breakfast|meals?|hungry|food)\b/;
const STUDY = /\b(quiz|exams?|all[- ]?nighter|study(?:ing)?|instamart|grocer(?:y|ies))\b/;
/** If nothing in the first search is affordable or allowed, try the neighbour. */
const ALTERNATIVE: Record<string, string> = { "energy drink": "cold coffee", "cold coffee": "energy drink", maggi: "chips" };

const matches = (terms: [string, RegExp][], text: string) => terms.filter(([, pattern]) => pattern.test(text)).map(([term]) => term);

/** Swiggy's grocery search is loose: "cold coffee" also returns milkshakes, and "maggi" returns spice mix. */
const PRODUCT_NAMES: Record<string, RegExp> = {
  "energy drink": /\benergy\b(?!.*\b(?:bars?|bites)\b)|\bred ?bull\b/i,
  "cold coffee": /^(?!.*\b(?:instant|powder)\b).*(?:coffee|latte|frapp|cappuccino)/i,
  maggi: /noodle|ramen|pasta|macaroni/i,
  chips: /\bchips\b|\bcrisps\b|\bnachos\b/i,
};

export function keepRelevant<T extends { name: string }>(vertical: Vertical, query: string, items: T[]): T[] {
  if (vertical === "INSTAMART") {
    const pattern = PRODUCT_NAMES[query];
    return pattern ? items.filter((i) => pattern.test(i.name)) : items;
  }
  // Dish names may omit the category (a "Margherita" is a pizza), so only narrow when some names match.
  const pattern = FOOD_TERMS.find(([term]) => term === query)?.[1];
  const named = pattern ? items.filter((i) => pattern.test(i.name.toLowerCase())) : [];
  return named.length ? named : items;
}

function statedBudget(text: string): number | undefined {
  const found =
    /(?:₹|\brs\.?|\binr)\s*(\d{2,5})\b/.exec(text) ??
    /\b(?:under|below|within|less than|max(?:imum)?|upto|up to|budget(?: of| is)?)\s+(\d{2,5})\b/.exec(text) ??
    /\b(\d{2,5})\s*(?:rs|rupees|bucks)\b/.exec(text);
  return found ? Number(found[1]) * 100 : undefined;
}

/** Plain keyword rules. No AI, so the same message always takes the same route. */
export function routeMessage(message: string, scenario: Scenario, usualBudgetPaise: number): Route {
  const text = message.toLowerCase();
  const noKettle = /\b(?:no|without(?: a| my)?|don'?t have a) kettle\b/.test(text);
  const wants = noKettle ? text.replace(/\bkettle\b/g, "") : text;
  const budgetPaise = statedBudget(text) ?? usualBudgetPaise;
  const vegOnly = /(?<!non[- ]?)\bveg(?:etarian|gie)?\b/.test(text);

  let food = matches(FOOD_TERMS, wants);
  let instamart = matches(INSTAMART_TERMS, wants);
  const nothingNamed = !food.length && !instamart.length;
  const mealAsked = MEAL.test(wants);
  const studyAsked = STUDY.test(wants);

  if (!food.length && (mealAsked || (nothingNamed && !studyAsked && scenario !== "QUIZ_NIGHT"))) {
    // A general meal request: start with dishes that usually fit the budget.
    food = budgetPaise < 15_000 ? ["dosa", "shawarma"] : budgetPaise < 28_000 ? ["shawarma", "dosa"] : ["biryani", "shawarma"];
  }
  if (!instamart.length && !food.length) instamart = ["energy drink"]; // Study words, or quiz night with nothing named.
  const first = instamart[0];
  const other = first && ALTERNATIVE[first];
  if (other && instamart.length === 1) instamart = [first, other];

  return {
    searches: { ...(food.length ? { FOOD: food.slice(0, 2) } : {}), ...(instamart.length ? { INSTAMART: instamart.slice(0, 2) } : {}) },
    budgetPaise, vegOnly, noKettle,
  };
}
