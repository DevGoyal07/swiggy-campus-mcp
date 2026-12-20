import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { rupees } from "../../lib/client/format";
import { actions, iPaid, selectPool, useCampus, type Draft } from "../../lib/client/store";
import type { PoolView } from "../../lib/client/types";
import { Badge } from "../Badge";
import { DishPicker, linesTotal, Quantity } from "./DishPicker";
import { LockerDeliveryCard } from "./LockerDeliveryCard";
import { PastOrderMates } from "./PastOrderMates";
import { PoolSplit } from "./PoolSplit";

const HOLD_PAISE = 4900;
const TIERS = [[1, 4900], [2, 2500], [3, 1500], [4, 500]] as const;
const CTA = "w-full rounded-2xl bg-brand-deep px-5 py-3.5 text-[18px] font-extrabold text-white transition-colors enabled:hover:bg-[#e64a00] disabled:opacity-50";

export function WingCartDrawer() {
  const pool = useCampus(selectPool);
  const draft = useCampus((s) => s.draft);
  const me = useCampus((s) => s.campus?.student);
  const joined = pool !== undefined && iPaid(pool, me?.id);
  const sent = pool?.status === "DISPATCHED" || pool?.status === "AT_LOCKER";
  // A draft for another pool must not be shown as part of this one.
  const activeDraft = draft && (!pool || draft.poolId === pool.id) && !joined ? draft : null;

  return (
    <section aria-label="WingCart" className="flex min-h-[480px] flex-col rounded-card bg-white shadow-card xl:min-h-0">
      <div aria-hidden className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-[#d4d5dd]" />
      {/* The key starts the sent view at its top, so the refund is in sight. */}
      <div key={sent ? "sent" : "open"} data-testid="cart-scroll" className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 pb-5 pt-3">
        <Heading pool={pool} draft={activeDraft} />
        {sent ? (
          <LockerDeliveryCard pool={pool} />
        ) : (
          <>
            <DensityMeter paidCount={pool?.paidCount ?? 0} joining={activeDraft !== null} />
            {pool && <FeeComparison pool={pool} />}
            {pool && <CapBar pool={pool} />}
            {pool && pool.members.length > 0 && <PoolSplit pool={pool} canAdd={joined && pool.status === "OPEN" && pool.vertical === "FOOD"} />}
            {pool?.status === "OPEN" && joined && <PastOrderMates pool={pool} />}
          </>
        )}
      </div>
      {activeDraft ? <PayBar draft={activeDraft} /> : pool && joined && !sent ? <DispatchBar key={pool.id} pool={pool} /> : null}
      <DishPicker pool={pool} />
      {!activeDraft && !joined && !sent && (
        <p className="border-t border-[#e6e6ee] px-5 py-4 text-[15px] text-ink-2">Ask the concierge for something to eat, then join with your pick.</p>
      )}
    </section>
  );
}

function Heading({ pool, draft }: { pool?: PoolView; draft: Draft | null }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[24px] font-extrabold leading-tight tracking-tight">WingCart</h2>
        {pool && <Status pool={pool} />}
      </div>
      <p className="mt-1 text-[15px] text-ink-2">
        {pool ? <><b className="text-ink">{pool.merchantName}</b>, {pool.windowLabel}</> : draft ? <><b className="text-ink">{draft.merchantName}</b>, new pool for your hostel</> : "No pool yet"}
      </p>
    </div>
  );
}

function Status({ pool }: { pool: PoolView }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, Math.floor((Date.parse(pool.cutoffAt) - now) / 1000));
  const text = {
    OPEN: `Closes in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`, AWAITING_DISPATCH: "Ready to send", LOCKED: "Placing order",
    DISPATCHED: "On the way", AT_LOCKER: "At the locker", DISPATCH_FAILED: "Order failed", REFUNDED: "Refunded", CANCELLED_REFUNDED: "Cancelled",
  }[pool.status];
  return <span data-testid="pool-status" className="text-[15px] font-bold tabular-nums text-ink-2">{text}</span>;
}

function DensityMeter({ paidCount, joining }: { paidCount: number; joining: boolean }) {
  return (
    <div>
      <p className="text-[15px] font-bold">
        {paidCount === 0 ? "More people, smaller fee" : `${paidCount} paid in. ${paidCount < 4 ? `${4 - paidCount} more to reach ₹5 each` : "Lowest fee reached"}`}
      </p>
      <ol className="mt-2 grid grid-cols-4 gap-1.5" aria-label="Delivery fee per person by pool size">
        {TIERS.map(([size, fee]) => {
          const reached = paidCount >= size;
          const current = Math.min(paidCount, 4) === size;
          const next = joining && Math.min(paidCount + 1, 4) === size && !current;
          return (
            <li key={size} aria-current={current ? "step" : undefined}>
              <div className={`h-2.5 rounded-full transition-colors duration-500 ${reached ? "bg-brand-deep" : next ? "bg-[#ffc9ad]" : "bg-[#e6e6ee]"}`} />
              <p className={`mt-1.5 text-[18px] ${current ? "font-extrabold text-ink" : "font-semibold text-ink-3"}`}>{rupees(fee)}</p>
              <p className="text-[13px] text-ink-3">{size === 4 ? "4 or more" : size === 1 ? "1 person" : `${size} people`}</p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function FeeComparison({ pool: { feeComparison: fee, paidCount, cartFee } }: { pool: PoolView }) {
  if (paidCount === 0) return null;
  return (
    <div data-testid="fee-comparison" className="rounded-2xl bg-soft p-4">
      <div className="grid grid-cols-[1.25fr_1fr] gap-3">
        <div>
          <p className="text-[14px] font-semibold text-ink-2">Real Swiggy charges per head</p>
          <p className="mt-1 text-[26px] font-extrabold leading-none tabular-nums" data-testid="real-fee">{rupees(fee.realFeePerHeadPaise)}</p>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-ink-3"><Badge tone={fee.realFeeSource} />{rupees(cartFee.feePaise)} ÷ {paidCount}</p>
        </div>
        <div>
          <p className="text-[14px] font-semibold text-ink-2">Swiggy Campus price</p>
          <p className="mt-1 text-[26px] font-extrabold leading-none tabular-nums text-[#c73e00]" data-testid="campus-price">{rupees(fee.campusPricePaise)}</p>
          <p className="mt-2 text-[13px] leading-5 text-ink-3">per person at this size</p>
        </div>
      </div>
      {cartFee.note && <p data-testid="charges-note" className="mt-2.5 text-[13px] leading-snug text-ink-2">{cartFee.note}</p>}
      {fee.subsidyLabel && (
        <p data-testid="subsidy" className="mt-3 border-t border-[#d9d9e3] pt-3 text-[14px] leading-snug text-ink-2">
          <b className="text-ink">{rupees(fee.subsidyPerHeadPaise)} each</b> {fee.subsidyLabel} <b className="text-ink">(modeled, not a batching saving)</b>
        </p>
      )}
    </div>
  );
}

function CapBar({ pool }: { pool: PoolView }) {
  const share = Math.min(100, (pool.estimatedPayablePaise / pool.maxBasketPaise) * 100);
  return (
    <div>
      <div className="flex justify-between text-[14px]">
        <span className="font-semibold text-ink-2">Final bill, fees included</span>
        <span className="font-bold tabular-nums">{rupees(pool.estimatedPayablePaise)} of {rupees(pool.maxBasketPaise)}</span>
      </div>
      <div role="progressbar" aria-label="Pool bill against the ₹1000 limit" aria-valuenow={Math.round(share)} aria-valuemin={0} aria-valuemax={100} className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#e6e6ee]">
        <div className={`h-full rounded-full transition-[width] duration-500 ${share > 90 ? "bg-[#b91c1c]" : "bg-ink"}`} style={{ width: `${share}%` }} />
      </div>
    </div>
  );
}

function PayBar({ draft }: { draft: Draft }) {
  const busy = useCampus((s) => s.busy);
  const { lines, merchantId, merchantName } = draft;
  const totalPaise = linesTotal(lines);
  return (
    <div className="border-t border-[#e6e6ee] px-5 py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[16px] font-bold leading-snug">{lines.length === 1 ? lines[0]!.name : `Your ${lines.length} dishes`}</p>
          <p className="text-[14px] text-ink-3">{rupees(totalPaise)} + {rupees(HOLD_PAISE)} held. Unused fee comes back.</p>
        </div>
        <button type="button" onClick={actions.clearDraft} className="shrink-0 text-[14px] font-bold text-ink-2 underline underline-offset-4">Remove{lines.length > 1 && " all"}</button>
      </div>
      <ul aria-label="Your dishes" className="mt-2 flex max-h-32 flex-col gap-1.5 overflow-y-auto">
        {lines.map((l) => (
          <li key={l.skuId} className="flex items-center justify-between gap-3 text-[14px]">
            <span className="min-w-0 flex-1 leading-snug text-ink-2">{lines.length > 1 ? l.name : "How many"}</span>
            <span className="font-bold tabular-nums">{rupees(l.pricePaise * l.qty)}</span>
            <Quantity name={l.name} qty={l.qty} onChange={(qty) => actions.setQuantity(l.skuId, qty)} />
          </li>
        ))}
      </ul>
      {draft.vertical === "FOOD" && (
        <button type="button" onClick={() => actions.openPicker({ merchantId, merchantName, poolId: null })} className="mt-2 flex items-center gap-1 text-[14px] font-bold text-[#c73e00]"><Plus size={14} aria-hidden />Add another dish</button>
      )}
      <button type="button" disabled={busy !== null} onClick={() => void actions.pay()} className={`mt-3 ${CTA}`}>
        {busy === "pay" ? "Locking…" : `Pay ${rupees(totalPaise + HOLD_PAISE)} to lock`}
      </button>
      <p className="mt-2.5 flex items-center justify-center gap-2 text-[14px] text-ink-2"><Badge tone="SIMULATED">SIMULATED ESCROW</Badge>No real money moves</p>
    </div>
  );
}

function DispatchBar({ pool }: { pool: PoolView }) {
  const busy = useCampus((s) => s.busy);
  const realOrders = useCampus((s) => s.status?.realOrders ?? false);
  const [confirming, setConfirming] = useState(false);
  if (pool.status !== "OPEN" && pool.status !== "AWAITING_DISPATCH") {
    return <p className="border-t border-[#e6e6ee] px-5 py-4 text-[15px] text-ink-2">{pool.status === "LOCKED" ? "Waiting for the order to be confirmed." : "This order did not go through."}</p>;
  }
  const missing = pool.minMembers - pool.paidCount;
  return (
    <div className="border-t border-[#e6e6ee] px-5 py-4">
      {confirming ? (
        <div role="group" aria-label="Confirm dispatch">
          <p className="text-[16px] font-bold leading-snug">Send {pool.paidCount} orders to {pool.merchantName} for {rupees(pool.estimatedPayablePaise)}?</p>
          <p className="mt-1 text-[14px] text-ink-2">
            {realOrders ? "This places a REAL cash-on-delivery order that cannot be cancelled." : "Nobody can join after this. No real order is placed."}
          </p>
          <div className="mt-3 flex gap-3">
            <button type="button" disabled={busy !== null} onClick={() => setConfirming(false)} className="rounded-2xl border-2 border-[#d4d5dd] px-5 text-[16px] font-bold text-ink-2">Back</button>
            <button type="button" disabled={busy !== null} onClick={() => void actions.dispatch(pool.id)} className={CTA}>{busy === "dispatch" ? "Sending…" : "Confirm dispatch"}</button>
          </div>
        </div>
      ) : (
        <button type="button" disabled={missing > 0} onClick={() => setConfirming(true)} className={CTA}>
          {missing > 0 ? `Needs ${missing} more to dispatch` : `Dispatch for ${pool.paidCount}`}
        </button>
      )}
      {!realOrders && <p className="mt-2.5 flex items-center justify-center gap-2 text-[14px] text-ink-2"><Badge tone="SIMULATED">SIMULATED DISPATCH</Badge>Always needs your click</p>}
    </div>
  );
}
