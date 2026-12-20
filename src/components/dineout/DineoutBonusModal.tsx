import { Star, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { dayLabel, rupees, slotLabel } from "../../lib/client/format";
import { actions, useCampus } from "../../lib/client/store";
import type { DineoutVenue } from "../../lib/client/types";
import { estimateTable, splitBill } from "../../lib/domain/bill-split";
import { Badge } from "../Badge";

const TIMES = ["19:00", "19:30", "20:00", "20:30", "21:00"];
const BUDGETS = [30_000, 40_000, 60_000, 80_000];
const APPETITES = [{ weight: 1, label: "Light" }, { weight: 2, label: "Regular" }, { weight: 3, label: "Big" }] as const;
const SEATS = 6;
const SELECT = "rounded-xl border-2 border-[#d4d5dd] bg-white px-3 py-1.5 text-[15px] font-bold text-ink disabled:opacity-60";

interface Seat {
  id: string;
  name: string;
  seated: boolean;
  weight: number;
}

/** Read-only: it compares restaurants and splits an estimate. There is deliberately no booking button. */
export function DineoutBonusModal() {
  const open = useCampus((s) => s.dineoutOpen);
  return open ? <Planner /> : null;
}

function Planner() {
  const dialog = useRef<HTMLDialogElement>(null);
  const campus = useCampus((s) => s.campus);
  const plan = useCampus((s) => s.dineoutPlan);
  const venueId = useCampus((s) => s.dineoutVenueId);
  const loading = useCampus((s) => s.busy === "dineout");
  const error = useCampus((s) => s.error);
  const [seats, setSeats] = useState<Seat[]>(() => {
    const people = campus ? [{ id: campus.student.id, name: "You" }, ...campus.orderMates.map(({ id, name }) => ({ id, name }))] : [{ id: "me", name: "You" }];
    while (people.length < SEATS) people.push({ id: `guest-${people.length}`, name: "Guest" });
    return people.slice(0, SEATS).map((p) => ({ ...p, seated: true, weight: 2 }));
  });
  const [timeSlot, setTimeSlot] = useState("20:00");
  const [budget, setBudget] = useState(40_000);

  useEffect(() => dialog.current?.showModal(), []);
  useEffect(() => void actions.planDineout({ timeSlot, perHeadBudgetPaise: budget }), [timeSlot, budget]);

  const venue = plan?.venues.find((v) => v.venueId === venueId);
  const change = (id: string, patch: Partial<Seat>) => setSeats((all) => all.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const seated = seats.filter((s) => s.seated);

  return (
    <dialog
      ref={dialog} aria-labelledby="dineout-title" onClose={actions.closeDineout}
      className="m-auto flex max-h-[94vh] w-[1320px] max-w-[96vw] flex-col overflow-hidden rounded-card bg-white text-ink shadow-2xl backdrop:bg-black/55"
    >
      <header className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-[#e6e6ee] px-6 py-4">
        <h2 id="dineout-title" className="text-[24px] font-extrabold leading-tight tracking-tight">Table for six</h2>
        <label className="flex items-center gap-2 text-[15px] font-semibold text-ink-2">
          Arrive at
          <select value={timeSlot} disabled={loading} onChange={(e) => setTimeSlot(e.target.value)} className={SELECT}>
            {TIMES.map((t) => <option key={t} value={t}>{slotLabel(t)}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-[15px] font-semibold text-ink-2">
          Budget per person
          <select value={budget} disabled={loading} onChange={(e) => setBudget(Number(e.target.value))} className={SELECT}>
            {BUDGETS.map((b) => <option key={b} value={b}>{rupees(b)}</option>)}
          </select>
        </label>
        <button type="button" aria-label="Close planner" onClick={() => dialog.current?.close()} className="ml-auto grid size-10 place-items-center rounded-full bg-soft text-ink-2 hover:bg-[#e4e4ec]"><X size={20} /></button>
      </header>

      {error && <p role="alert" className="bg-[#b91c1c] px-6 py-2.5 text-[15px] font-semibold text-white">{error}</p>}

      <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[350px_minmax(0,1fr)_420px]">
        <section aria-label="Restaurants" className="flex flex-col gap-3 bg-soft p-5">
          {plan ? plan.venues.map((v) => <VenueOption key={v.venueId} venue={v} selected={v.venueId === venueId} disabled={loading} />) : (
            <p className="text-[15px] text-ink-2">{loading ? "Asking Swiggy Dineout…" : "No restaurants to show. Change the time or budget to try again."}</p>
          )}
        </section>
        <section aria-label="Floor plan" className="flex flex-col p-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[18px] font-extrabold">{seated.length} at the table</h3>
            <Badge tone="SIMULATED">SIMULATED FLOOR PLAN</Badge>
          </div>
          <FloorPlan seats={seats} onToggle={(seat) => change(seat.id, { seated: !seat.seated })} />
          {venue && <SlotNote venue={venue} timeSlot={timeSlot} loading={loading} />}
        </section>
        <section aria-label="Bill split" className="border-l border-[#e6e6ee] p-5">
          {/* A new restaurant or table size starts from a new estimate. */}
          {venue && <BillSplit key={`${venue.venueId}:${seated.length}`} venue={venue} seated={seated} onWeight={(id, weight) => change(id, { weight })} />}
        </section>
      </div>

      <footer className="flex flex-wrap items-center gap-3 border-t border-[#e6e6ee] px-6 py-4 text-[15px] text-ink-2">
        <Badge tone="SIMULATED">SIMULATED PREVIEW</Badge>
        Booking is blocked in this prototype, so no table is reserved.
        <button type="button" onClick={() => dialog.current?.close()} className="ml-auto rounded-2xl bg-ink px-7 py-2.5 text-[16px] font-extrabold text-white">Done</button>
      </footer>
    </dialog>
  );
}

function VenueOption({ venue, selected, disabled }: { venue: DineoutVenue; selected: boolean; disabled: boolean }) {
  return (
    <button
      type="button" aria-pressed={selected} disabled={disabled} onClick={() => void actions.pickDineoutVenue(venue.venueId)} data-testid={`dineout-${venue.venueId}`}
      className="rounded-2xl border-2 border-transparent bg-white p-4 text-left shadow-card transition-colors aria-pressed:border-brand-deep"
    >
      <span className="flex items-start justify-between gap-3">
        <span className="text-[17px] font-extrabold leading-tight">{venue.name}</span>
        {venue.rating !== null && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#0c7a50] px-1.5 py-0.5 text-[14px] font-bold text-white"><Star size={13} className="fill-white" aria-hidden />{venue.rating}</span>
        )}
      </span>
      <span className="mt-1 block text-[14px] leading-snug text-ink-2">{[venue.cuisines.join(", "), `${rupees(venue.costForTwoPaise)} for two`].filter(Boolean).join(" • ")}</span>
      <span className="block text-[14px] leading-snug text-ink-3">{[venue.area, venue.timings].filter(Boolean).join(" • ")}</span>
      {venue.offer && <span className="mt-2.5 block rounded-lg bg-green px-2.5 py-1 text-[15px] font-bold text-white">{venue.offer.title}</span>}
      <span className="mt-2.5 flex items-center justify-between gap-2">
        <span className="text-[15px]"><b className="text-[18px] font-extrabold">~{rupees(venue.perHeadPaise)}</b> each{!venue.fitsBudget && <span className="block text-[14px] font-bold text-[#b91c1c]">over budget</span>}</span>
        {venue.replayed ? <Badge tone="REPLAYED" /> : <Badge tone="LIVE" />}
      </span>
    </button>
  );
}

function FloorPlan({ seats, onToggle }: { seats: Seat[]; onToggle: (seat: Seat) => void }) {
  const row = (from: number) => (
    <div className="flex justify-evenly">{seats.slice(from, from + 3).map((seat, i) => <SeatButton key={seat.id} seat={seat} number={from + i + 1} onToggle={onToggle} />)}</div>
  );
  return (
    <div className="relative my-4 flex flex-1 flex-col justify-center gap-3 rounded-2xl bg-[#f6f1ea] px-4 py-12">
      <span aria-hidden className="absolute inset-x-[18%] top-0 rounded-b-lg bg-[#cfe3ee] px-3 py-1 text-center text-[13px] font-semibold text-ink-2">Window</span>
      {row(0)}
      <div aria-hidden className="mx-auto grid h-24 w-[88%] place-items-center rounded-3xl bg-[#c99b6d] text-[16px] font-bold text-[#3b2410]">Table for 6</div>
      {row(3)}
      <span aria-hidden className="absolute bottom-0 left-6 rounded-t-lg bg-[#d8d3cb] px-4 py-1 text-[13px] font-semibold text-ink-2">Entrance</span>
    </div>
  );
}

function SeatButton({ seat, number, onToggle }: { seat: Seat; number: number; onToggle: (seat: Seat) => void }) {
  const me = number === 1;
  return (
    <button
      type="button" aria-pressed={seat.seated} disabled={me} onClick={() => onToggle(seat)} aria-label={`Seat ${number}: ${seat.name}`}
      className="group flex w-24 flex-col items-center gap-1 text-[15px] font-bold text-ink-3 aria-pressed:text-ink"
    >
      <span className="grid size-16 place-items-center rounded-2xl border-2 border-dashed border-[#9a8f82] text-[22px] font-extrabold transition-colors group-aria-pressed:border-solid group-aria-pressed:border-brand-deep group-aria-pressed:bg-brand-deep group-aria-pressed:text-white">
        {seat.seated ? seat.name[0] : "+"}
      </span>
      {seat.name}
    </button>
  );
}

function SlotNote({ venue, timeSlot, loading }: { venue: DineoutVenue; timeSlot: string; loading: boolean }) {
  return (
    <p data-testid="dineout-slots" className="text-[14px] leading-snug text-ink-2">
      {venue.slots ? (
        <><b className="text-ink">Swiggy found {venue.slots.count} slots for {dayLabel(venue.slots.date)}{venue.replayed ? " when recorded" : ""}.</b> It did not list their times, so {slotLabel(timeSlot)} is not confirmed.</>
      ) : loading ? "Checking slots…" : "Swiggy did not say how many slots are open."}
    </p>
  );
}

function BillSplit({ venue, seated, onWeight }: { venue: DineoutVenue; seated: Seat[]; onWeight: (id: string, weight: number) => void }) {
  const estimate = estimateTable(venue.costForTwoPaise, seated.length, venue.offer?.percentOff);
  const [typed, setTyped] = useState<string | null>(null);
  const entered = Math.round(Number(typed) * 100);
  const valid = typed === null || (typed.trim() !== "" && Number.isSafeInteger(entered) && entered >= 0 && entered <= 10_000_000);
  const totalPaise = typed !== null && valid ? entered : estimate.totalPaise;
  const shares = splitBill(totalPaise, seated.map((s) => s.weight));
  return (
    <>
      <h3 className="text-[18px] font-extrabold">Split the bill</h3>
      <dl className="mt-3 flex flex-col gap-1.5 text-[15px]">
        <div className="flex justify-between gap-3"><dt className="text-ink-2">{rupees(venue.costForTwoPaise)} for two × {seated.length} people</dt><dd className="font-bold tabular-nums">{rupees(estimate.menuPaise)}</dd></div>
        {venue.offer && <div className="flex justify-between gap-3"><dt className="text-ink-2">{venue.offer.percentOff}% off if pre-booked</dt><dd className="font-bold tabular-nums text-[#0c7a50]">−{rupees(estimate.discountPaise)}</dd></div>}
      </dl>
      <label className="mt-3 flex items-center justify-between gap-3 border-t border-[#e6e6ee] pt-3 text-[16px] font-extrabold">
        {typed === null ? "Estimated bill" : "Your bill"}
        <span className="flex items-center gap-1 rounded-xl border-2 border-[#d4d5dd] px-3 py-1.5 focus-within:border-ink">
          ₹<input
            aria-label="Bill total in rupees" aria-invalid={!valid} type="number" min={0} max={100000} step="0.01" value={typed ?? estimate.totalPaise / 100} onChange={(e) => setTyped(e.target.value)}
            className="w-24 bg-transparent text-right text-[18px] font-extrabold tabular-nums outline-none"
          />
        </span>
      </label>
      <p className="mt-2 text-[13px] leading-snug text-ink-3">
        {valid ? "A guess from Swiggy's cost for two. Taxes and bank offers are not included. Type the real bill when it comes." : "Enter an amount up to ₹1,00,000. Showing the estimate until then."}
      </p>
      <ul aria-label="Each person's share" className="mt-3 divide-y divide-[#e6e6ee]">
        {seated.map((seat, i) => (
          <li key={seat.id} className="flex items-center gap-3 py-2.5">
            <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{seat.name}</span>
            <span role="group" aria-label={`${seat.name}'s appetite`} className="flex rounded-full bg-soft p-0.5">
              {APPETITES.map(({ weight, label }) => (
                <button key={weight} type="button" aria-pressed={seat.weight === weight} onClick={() => onWeight(seat.id, weight)} className="rounded-full px-2.5 py-1 text-[13px] font-semibold text-ink-2 aria-pressed:bg-ink aria-pressed:text-white">{label}</button>
              ))}
            </span>
            <span data-testid="dineout-share" className="w-20 text-right text-[16px] font-extrabold tabular-nums">{rupees(shares[i]!)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
