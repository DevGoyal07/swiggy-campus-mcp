"use client";

import { ArrowRight, MapPin, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CRAVINGS, DINEOUT_UPTO_PERCENT } from "../../lib/client/cravings";
import { actions } from "../../lib/client/store";
import type { Scenario } from "../../lib/client/types";
import { FoodArt } from "./FoodArt";

const TILES = [
  { title: "FOOD DELIVERY", line: "FROM RESTAURANTS", pill: "₹5 DELIVERY IN A POOL OF 4*", art: "biryani", scenario: "POST_LAB_LUNCH" },
  { title: "INSTAMART", line: "SNACKS FOR QUIZ NIGHT", pill: "₹5 DELIVERY IN A POOL OF 4*", art: "basket", scenario: "QUIZ_NIGHT" },
  { title: "DINEOUT", line: "EAT OUT & SPLIT THE BILL", pill: `UPTO ${DINEOUT_UPTO_PERCENT}% OFF`, art: "table", scenario: "DINEOUT_PLAN" },
] as const satisfies readonly { scenario: Scenario; [key: string]: string }[];

/** Landing page. It makes no Swiggy calls itself; everything opens the workspace. */
export function HomeShell() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [leaving, setLeaving] = useState(false);
  const enter = async (how: Parameters<typeof actions.enter>[0]) => {
    if (leaving) return;
    setLeaving(true);
    await actions.enter(how);
    router.push("/");
  };

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <div className="bg-brand-deep pb-14">
        <header className="mx-auto flex max-w-[1480px] items-center justify-between gap-4 px-6 py-6">
          <p className="text-[30px] font-extrabold tracking-tight text-white">Swiggy Campus</p>
          <span className="rounded-md bg-ink px-2 py-0.5 text-[13px] font-bold leading-5 text-white">CONCEPT PROTOTYPE</span>
        </header>
        <div className="mx-auto max-w-[1480px] px-6">
          <h1 className="mx-auto mt-2 max-w-[900px] text-balance text-center text-[40px] font-extrabold leading-[1.12] tracking-tight text-white md:text-[54px]">Order food & groceries with your hostel. Swiggy it!</h1>
          <form
            className="mx-auto mt-8 flex max-w-[920px] flex-wrap gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (text.trim()) void enter({ question: text.trim() });
            }}
          >
            <p className="flex items-center gap-3 rounded-2xl bg-white px-5 py-4 text-[17px] font-semibold text-ink-2"><MapPin size={22} className="text-brand-deep" aria-hidden /> Taramani IIT Gate Rd</p>
            <label className="flex min-w-[280px] flex-1 items-center gap-3 rounded-2xl bg-white py-2 pl-5 pr-2 focus-within:ring-4 focus-within:ring-ink">
              <input
                aria-label="What do you want to eat?" value={text} maxLength={500} onChange={(event) => setText(event.target.value)} placeholder="Try a dish and a budget"
                className="min-w-0 flex-1 bg-transparent text-[17px] text-ink outline-none placeholder:text-ink-3"
              />
              <button type="submit" aria-label="Search" disabled={!text.trim() || leaving} className="grid size-11 place-items-center rounded-xl text-ink-2 enabled:hover:bg-soft"><Search size={22} /></button>
            </label>
          </form>
          <div className="mt-10 grid gap-8 lg:grid-cols-3">
            {TILES.map((tile) => (
              <button
                key={tile.title} type="button" disabled={leaving} onClick={() => void enter({ scenario: tile.scenario })}
                className="group relative flex h-[300px] flex-col items-start overflow-hidden rounded-[36px] bg-white p-8 text-left shadow-[0_10px_30px_rgba(2,6,12,0.18)] focus-visible:outline-ink"
              >
                <span className="block text-[32px] font-extrabold leading-none tracking-tight text-ink-2">{tile.title}</span>
                <span className="mt-2 block text-[18px] font-semibold text-ink-3">{tile.line}</span>
                <span className="-ml-3 mt-4 rounded-full bg-gradient-to-r from-[#ffe3d3] to-white px-3 py-1.5 text-[16px] font-extrabold text-[#c73e00]">{tile.pill}</span>
                <span aria-hidden className="absolute bottom-8 left-8 grid size-14 place-items-center rounded-full bg-brand-deep text-white transition-transform group-hover:translate-x-1.5"><ArrowRight size={28} /></span>
                <FoodArt id={tile.art} className="absolute -bottom-5 -right-4 size-[200px]" />
              </button>
            ))}
          </div>
        </div>
      </div>

      <section aria-labelledby="cravings" className="mx-auto w-full max-w-[1480px] px-6 py-9">
        <h2 id="cravings" className="text-[26px] font-extrabold tracking-tight">What's on your mind?</h2>
        <ul className="mt-5 flex justify-between gap-6 overflow-x-auto pb-2">
          {CRAVINGS.map(({ id, label, prompt }) => (
            <li key={id}>
              <button type="button" disabled={leaving} onClick={() => void enter({ question: prompt })} className="group flex w-[148px] flex-col items-center gap-3 rounded-2xl p-1 text-[17px] font-bold text-ink-2">
                <FoodArt id={id} className="size-[124px] transition-transform group-hover:scale-105" />
                {label}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <footer className="mt-auto bg-soft py-5">
        <div className="mx-auto flex max-w-[1480px] flex-wrap justify-between px-6 gap-x-10 gap-y-2 text-[14px] text-ink-2">
          <p>*A modeled campus price, subsidized by batch commission + student ad/sampling revenue. Not a batching saving alone.</p>
          <p>Student competition concept. Not an official Swiggy product.</p>
        </div>
      </footer>
    </div>
  );
}
