/** Mess menus are sample campus data from data/seed/campus-context.json. They never come from Swiggy. */
export const MEALS = ["breakfast", "lunch", "snacks", "dinner"] as const;
export type Meal = (typeof MEALS)[number];
export type DayMenu = Record<Meal, string[]>;

export interface MessMenuSeed {
  /** Dishes worth walking to the mess for. A lunch or dinner with none of them is weak. */
  main_dishes: string[];
  /** The first day is today, the next is tomorrow, and so on. */
  messes: { id: string; name: string; zones: string[]; days: DayMenu[] }[];
}

const weakMeals = (menu: MessMenuSeed, day: DayMenu): Meal[] =>
  (["lunch", "dinner"] as const).filter((meal) => !day[meal].some((dish) => menu.main_dishes.includes(dish)));

/** Today's menu in every mess, with the student's own mess first. */
export function todaysMesses(menu: MessMenuSeed, zone: string | undefined) {
  return menu.messes
    .map(({ id, name, zones, days }) => ({ id, name, isYours: zone !== undefined && zones.includes(zone), meals: days[0]!, weakMeals: weakMeals(menu, days[0]!) }))
    .sort((a, b) => Number(b.isYours) - Number(a.isYours));
}

/** Mess Radar: is today's lunch in the student's own mess worth the walk? Decided by the dishes alone. */
export function messRadar(menu: MessMenuSeed, zone: string | undefined) {
  const mess = todaysMesses(menu, zone)[0];
  if (!mess) return null;
  const { lunch } = mess.meals;
  return { messName: mess.name, weak: mess.weakMeals.includes("lunch"), lunch, mainDish: lunch.find((dish) => menu.main_dishes.includes(dish)) ?? null };
}
