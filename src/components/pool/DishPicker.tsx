import { Minus, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { rupees } from "../../lib/client/format";
import { actions, useCampus, type CartLine } from "../../lib/client/store";
import type { PoolView } from "../../lib/client/types";
import { Badge } from "../Badge";

const ROUND = "grid size-8 place-items-center rounded-full border-2 border-ink text-ink transition-colors enabled:hover:bg-soft disabled:border-[#d4d5dd] disabled:text-ink-3";

export function Quantity({ name, qty, onChange }: { name: string; qty: number; onChange: (qty: number) => void }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      <button type="button" aria-label={`One less ${name}`} disabled={qty === 0} onClick={() => onChange(qty - 1)} className={ROUND}><Minus size={15} /></button>
      <span className="w-5 text-center text-[15px] font-extrabold tabular-nums">{qty}</span>
      <button type="button" aria-label={`Add ${name}`} disabled={qty >= 10} onClick={() => onChange(qty + 1)} className={ROUND}><Plus size={15} /></button>
    </span>
  );
}

/** Picks dishes from the pool's restaurant: for your draft, for you after paying, or for a simulated friend. */
export function DishPicker({ pool }: { pool?: PoolView }) {
  const target = useCampus((s) => s.picker);
  return target ? <Picker key={target.mateId ?? "me"} pool={pool} {...target} /> : null;
}

function Picker({ pool, merchantId, merchantName, mateId, mateName }: { pool?: PoolView } & NonNullable<ReturnType<typeof useCampus.getState>["picker"]>) {
  const dialog = useRef<HTMLDialogElement>(null);
  const busy = useCampus((s) => s.busy);
  const error = useCampus((s) => s.error);
  const draft = useCampus((s) => s.draft);
  const live = useCampus((s) => s.status?.mode === "LIVE");
  const [dishes, setDishes] = useState<(Omit<CartLine, "qty"> & { isVeg: boolean })[] | null>(null);
  const [wanted, setWanted] = useState<Record<string, number>>({});

  useEffect(() => dialog.current?.showModal(), []);
  useEffect(() => {
    let open = true;
    void actions.loadMenu(merchantId, mateId).then((list) => open && setDishes(list));
    return () => void (open = false);
  }, [merchantId, mateId]);

  const lines = (dishes ?? []).flatMap((d) => (wanted[d.skuId] ? [{ skuId: d.skuId, name: d.name, pricePaise: d.pricePaise, qty: wanted[d.skuId]! }] : []));
  const totalPaise = linesTotal(lines);
  const count = lines.reduce((sum, l) => sum + l.qty, 0);
  const roomPaise = pool ? pool.maxBasketPaise - pool.basketTotalPaise - pool.cartFee.feePaise - linesTotal(draft?.poolId === pool.id ? draft.lines : []) : null;
  const tooMuch = roomPaise !== null && totalPaise > roomPaise;

  return (
    <dialog
      ref={dialog} aria-labelledby="picker-title" onClose={actions.closePicker}
      className="m-auto flex max-h-[86vh] w-[520px] max-w-[94vw] flex-col overflow-hidden rounded-card bg-white text-ink shadow-2xl backdrop:bg-black/55"
    >
      <header className="flex items-start justify-between gap-3 border-b border-[#e6e6ee] px-5 py-4">
        <div>
          <h2 id="picker-title" className="text-[20px] font-extrabold leading-tight">{mateName ? `Add dishes as ${mateName}` : "Add dishes"}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[14px] text-ink-2">{merchantName}{!live && <Badge tone="REPLAYED">REPLAYED MENU</Badge>}{mateName && <Badge tone="SIMULATED">SIMULATED FRIEND</Badge>}</p>
        </div>
        <button type="button" aria-label="Close dishes" onClick={() => dialog.current?.close()} className="grid size-9 shrink-0 place-items-center rounded-full bg-soft text-ink-2 hover:bg-[#e4e4ec]"><X size={18} /></button>
      </header>
      {error && <p role="alert" className="bg-[#b91c1c] px-5 py-2.5 text-[14px] font-semibold text-white">{error}</p>}
      <ul aria-label="Dishes" className="min-h-0 flex-1 divide-y divide-[#e6e6ee] overflow-y-auto px-5">
        {dishes?.map((d) => (
          <li key={d.skuId} className="flex items-center gap-3 py-2.5">
            <p className="min-w-0 flex-1 text-[15px] font-bold leading-snug">
              {d.isVeg && <span role="img" aria-label="Vegetarian" className="mr-1.5 inline-block size-2.5 rounded-full bg-green" />}
              {d.name}<span className="block text-[14px] font-medium text-ink-3">{rupees(d.pricePaise)}</span>
            </p>
            <Quantity name={d.name} qty={wanted[d.skuId] ?? 0} onChange={(qty) => setWanted((w) => ({ ...w, [d.skuId]: qty }))} />
          </li>
        ))}
        {dishes?.length === 0 && <li className="py-4 text-[15px] text-ink-2">No other dishes to show.</li>}
        {!dishes && <li className="py-4 text-[15px] text-ink-2">Loading dishes…</li>}
      </ul>
      <footer className="border-t border-[#e6e6ee] px-5 py-4">
        {roomPaise !== null && <p className={`mb-2 text-[14px] ${tooMuch ? "font-bold text-[#b91c1c]" : "text-ink-2"}`}>Room left under the {rupees(pool!.maxBasketPaise)} limit: {rupees(Math.max(0, roomPaise))}</p>}
        <button
          type="button" disabled={count === 0 || tooMuch || busy !== null} onClick={() => void actions.addDishes(lines)}
          className="w-full rounded-2xl bg-brand-deep px-5 py-3 text-[17px] font-extrabold text-white transition-colors enabled:hover:bg-[#e64a00] disabled:opacity-50"
        >
          {count === 0 ? "Choose a dish" : `Add ${count} ${count === 1 ? "dish" : "dishes"}, ${rupees(totalPaise)}`}
        </button>
        <p className="mt-2.5 flex items-center justify-center gap-2 text-[14px] text-ink-2"><Badge tone="SIMULATED">SIMULATED ESCROW</Badge>No real money moves</p>
      </footer>
    </dialog>
  );
}

export const linesTotal = (lines: readonly CartLine[]) => lines.reduce((sum, l) => sum + l.pricePaise * l.qty, 0);
