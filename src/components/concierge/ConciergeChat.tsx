import { ArrowUp, Star } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { rupees } from "../../lib/client/format";
import { actions, iPaid, sameCart, useCampus } from "../../lib/client/store";
import type { ConciergePick, ConciergeReply, PoolSuggestion, Scenario } from "../../lib/client/types";
import { Badge } from "../Badge";
import { artFor, FoodArt } from "../home/FoodArt";
import { ContextBanner } from "./ContextBanner";
import { MessMenu } from "./MessMenu";
import { TimetableUpload } from "./TimetableUpload";

const PROMPTS: Record<Scenario, string[]> = {
  POST_LAB_LUNCH: ["Shawarma under ₹200", "Lunch under ₹115", "Biryani under ₹300"],
  QUIZ_NIGHT: ["Energy drink and lunch under ₹200", "Shawarma under ₹200", "Cold coffee under ₹100"],
  DINEOUT_PLAN: ["Shawarma under ₹200", "Dosa for dinner under ₹150"],
};

export function ConciergeChat() {
  const campus = useCampus((s) => s.campus);
  const chat = useCampus((s) => s.chat);
  const busy = useCampus((s) => s.busy);
  const [text, setText] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const thinking = busy === "chat";

  // Keep the latest question at the top, so a long answer is read from its beginning.
  useEffect(() => {
    const questions = log.current?.querySelectorAll<HTMLElement>("[data-question]");
    const latest = questions?.[questions.length - 1];
    if (latest && log.current) log.current.scrollTop = latest.offsetTop - log.current.offsetTop;
  }, [chat.length]);

  const send = (message: string) => {
    if (!message.trim() || busy) return;
    setText("");
    void actions.ask(message.trim());
  };

  return (
    <section aria-label="Concierge" className="flex min-h-[560px] flex-col rounded-card bg-white p-5 shadow-card xl:min-h-0">
      <h2 className="text-[24px] font-extrabold leading-tight tracking-tight">What's on your mind{campus ? `, ${campus.student.name}` : ""}?</h2>
      <div ref={log} className="mt-3 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1" aria-live="polite">
        {campus && <ContextBanner campus={campus} />}
        {campus && <TimetableUpload />}
        <MessMenu />
        {chat.map((entry) =>
          entry.role === "user" ? (
            <p key={entry.id} data-question className="max-w-[85%] self-end rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-[15px] font-medium text-white">{entry.text}</p>
          ) : (
            <Answer key={entry.id} reply={entry.reply} />
          ),
        )}
        {thinking && <p className="text-[15px] text-ink-3">Checking Swiggy menus…</p>}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {(campus ? PROMPTS[campus.context.scenario] : []).map((prompt) => (
          <button
            key={prompt} type="button" disabled={busy !== null} onClick={() => send(prompt)}
            className="rounded-full bg-soft px-3.5 py-1.5 text-[14px] font-semibold text-ink-2 transition-colors hover:bg-[#e4e4ec]"
          >
            {prompt}
          </button>
        ))}
      </div>
      <form
        className="mt-3 flex items-center gap-2 rounded-2xl border-2 border-[#d4d5dd] bg-white py-1.5 pl-4 pr-1.5 focus-within:border-ink"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <input
          aria-label="Ask the concierge" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Try a dish and a budget"
          className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink-3"
        />
        <button type="submit" aria-label="Send" disabled={!text.trim() || busy !== null} className="grid size-10 place-items-center rounded-xl bg-brand-deep text-white disabled:opacity-40">
          <ArrowUp size={20} />
        </button>
      </form>
    </section>
  );
}

function Answer({ reply }: { reply: ConciergeReply }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[16px] font-semibold leading-snug">{reply.reply}</p>
      {reply.suggestions.map((s) => <Suggestion key={s.vertical} suggestion={s} />)}
      <p className="text-[13px] text-ink-3">
        {reply.rankedBy === "GEMINI" ? "Ranked by Gemini" : "Ranked by built-in rules"}. Budget {rupees(reply.budgetPaise)} including the pool fee.
      </p>
    </div>
  );
}

function Suggestion({ suggestion: { vertical, pool, picks, replayed, note } }: { suggestion: PoolSuggestion }) {
  return (
    <section aria-label={vertical === "FOOD" ? "Food pool" : "Instamart pool"}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[16px] font-extrabold">{vertical === "FOOD" ? "Food" : "Instamart"}{vertical === "FOOD" && pool ? ` from ${pool.merchantName}` : ""}</h3>
        {replayed ? <Badge tone="REPLAYED" /> : <Badge tone="LIVE" />}
      </div>
      {note && <p className="mt-1 text-[14px] leading-snug text-ink-2">{note}</p>}
      <ul className="mt-2.5 flex flex-col gap-2.5">
        {picks.map((pick) => <PickRow key={pick.skuId} vertical={vertical} pick={pick} />)}
      </ul>
    </section>
  );
}

function PickRow({ vertical, pick }: { vertical: PoolSuggestion["vertical"]; pick: ConciergePick }) {
  const pool = useCampus((s) => s.pools.find((p) => p.id === pick.openPoolId));
  const me = useCampus((s) => s.campus?.student.id);
  const adding = useCampus((s) => sameCart(s.draft, vertical, pick));
  const chosen = useCampus((s) => adding && s.draft!.lines.some((l) => l.skuId === pick.skuId));
  const joined = pool !== undefined && iPaid(pool, me);
  const closed = pool !== undefined && pool.status !== "OPEN";
  return (
    <li className={`rounded-2xl border p-3 transition-colors ${chosen ? "border-brand bg-[#fff7f1]" : "border-edge bg-white"}`}>
      <div className="flex items-start justify-between gap-3">
        <FoodArt id={artFor(pick.name)} className="size-11 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-bold leading-snug">
            {pick.isVeg && <span role="img" aria-label="Vegetarian" className="mr-1.5 inline-block size-2.5 rounded-full bg-green" />}
            {pick.name}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[14px] text-ink-3">
            {pick.merchantName}
            {pick.rating !== null && <span className="inline-flex items-center gap-1 font-semibold text-ink-2"><Star size={13} className="fill-green text-green" aria-hidden />{pick.rating}</span>}
            {pick.etaMins !== null && <span>{pick.etaMins} mins</span>}
          </p>
        </div>
        <p className="shrink-0 text-right">
          <span className="block text-[18px] font-extrabold">{rupees(pick.totalPaise)}</span>
          <span className="block text-[13px] text-ink-3">{rupees(pick.pricePaise)} + {rupees(pick.projectedFeePaise)} fee</span>
        </p>
      </div>
      <div className="mt-2 flex items-end justify-between gap-3">
        <p className="text-[14px] leading-snug text-ink-2">{pick.reason}</p>
        <button
          type="button" disabled={joined || closed} onClick={() => actions.choose(vertical, pick)} aria-pressed={chosen}
          className="shrink-0 rounded-xl border-2 border-brand-deep px-3.5 py-1.5 text-[14px] font-bold text-[#c73e00] transition-colors enabled:hover:bg-[#fff1e8] aria-pressed:bg-[#fff1e8] disabled:border-[#d4d5dd] disabled:text-ink-3"
        >
          {joined ? "You're in" : closed ? "Pool closed" : chosen ? "In WingCart" : adding ? "Add dish" : pick.openPoolId ? "Join pool" : "Start pool"}
        </button>
      </div>
    </li>
  );
}
