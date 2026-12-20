import { useState } from "react";
import { useCampus } from "../../lib/client/store";
import { MEALS } from "../../lib/domain/mess-menu";
import { Badge } from "../Badge";

/** Today's menu in the main messes. Sample campus data, never Swiggy's. */
export function MessMenu() {
  const messes = useCampus((s) => s.campus?.context.messes);
  const [chosen, setChosen] = useState<string | null>(null);
  const mess = messes?.find((m) => m.id === chosen) ?? messes?.[0];
  if (!messes || !mess) return null;
  return (
    <section aria-label="Mess menu" className="rounded-2xl border border-edge px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[16px] font-extrabold">Mess menu today</h3>
        <Badge tone="SEEDED">CAMPUS DATA</Badge>
      </div>
      <div role="group" aria-label="Choose a mess" className="mt-2 flex rounded-full bg-soft p-0.5">
        {messes.map((m) => (
          <button key={m.id} type="button" aria-pressed={m.id === mess.id} onClick={() => setChosen(m.id)} className="flex-1 rounded-full px-2 py-1 text-[13px] font-semibold text-ink-2 aria-pressed:bg-ink aria-pressed:text-white">
            {m.name.replace(/ Mess$/, "")}
          </button>
        ))}
      </div>
      <dl className="mt-2.5 grid grid-cols-[76px_1fr] gap-y-1.5 text-[14px] leading-snug">
        {MEALS.map((meal) => (
          <div key={meal} className="contents">
            <dt className="font-bold capitalize">{meal}</dt>
            <dd className="text-ink-2">{mess.meals[meal].join(", ")}{mess.weakMeals.includes(meal) && <b className="text-[#b91c1c]"> No main dish</b>}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[13px] text-ink-3">Sample menu for this prototype. Not from Swiggy.</p>
    </section>
  );
}
