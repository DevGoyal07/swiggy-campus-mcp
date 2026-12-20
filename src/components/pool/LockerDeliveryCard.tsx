import { Bike, Check, PackageCheck } from "lucide-react";
import { rupees } from "../../lib/client/format";
import { actions, useCampus } from "../../lib/client/store";
import type { PoolView } from "../../lib/client/types";
import { Badge } from "../Badge";
import { Confetti } from "./Confetti";
import { PoolSplit } from "./PoolSplit";
import { FeeComparison } from "./WingCartDrawer";

const DEMO_LOCKER = "locker_main_gate";

/** Where the (simulated) order is. Both states come from the pool itself. */
function Journey({ arrived, merchant, locker }: { arrived: boolean; merchant: string; locker: string }) {
  const steps = [
    { icon: Check, title: "Pool locked", line: "Everyone has paid", state: "past" },
    { icon: Bike, title: arrived ? "Delivered" : "On the way", line: `${arrived ? "Picked up from" : "Riding in from"} ${merchant}`, state: arrived ? "past" : "active" },
    { icon: PackageCheck, title: arrived ? "Ready to collect" : "Locker pickup", line: locker, state: arrived ? "active" : "next" },
  ] as const;
  return (
    <ol aria-label="Delivery journey">
      {steps.map(({ icon: Icon, title, line, state }, i) => (
        <li key={i} aria-current={state === "active" ? "step" : undefined} className="relative flex items-center gap-3 pb-3 last:pb-0">
          {i < 2 && <span aria-hidden className="absolute bottom-0 left-[17px] top-9 border-l-2 border-dotted border-[#cfd1db]" />}
          <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-full ${state === "past" ? "bg-[#e0f4e9] text-[#0c7a50]" : state === "active" ? "bg-brand-deep text-white" : "bg-soft text-ink-3"}`}><Icon size={18} /></span>
          <p className="min-w-0 text-[15px] font-bold leading-tight">{title}<span className="block truncate text-[14px] font-medium text-ink-3">{line}</span></p>
        </li>
      ))}
    </ol>
  );
}

export function LockerDeliveryCard({ pool }: { pool: PoolView }) {
  const busy = useCampus((s) => s.busy);
  const locker = useCampus((s) => s.campus?.context.lockers.find((l) => l.id === DEMO_LOCKER));
  const ledger = pool.myLedger;
  const simulatedOrder = pool.swiggyOrderId?.startsWith("SIM-") ?? true;

  return (
    <>
      {ledger && (
        <div>
          <p className="text-[16px] font-semibold text-ink-2">Back to you</p>
          <p data-testid="refund" className="text-[52px] font-extrabold leading-none tracking-tight text-[#0c7a50]">{rupees(ledger.refundedPaise)}</p>
          <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1.5 text-[15px] tabular-nums">
            <dt className="text-ink-2">Held when you locked</dt><dd className="text-right font-bold">{rupees(ledger.heldPaise)}</dd>
            <dt className="text-ink-2">Your food + {rupees(pool.projectedFeePaise)} fee</dt><dd className="text-right font-bold">{rupees(ledger.settledPaise)}</dd>
            <dt className="text-ink-2">Refunded</dt><dd className="text-right font-bold">{rupees(ledger.refundedPaise)}</dd>
          </dl>
          <p className="mt-3"><Badge tone="SIMULATED">SIMULATED ESCROW</Badge></p>
        </div>
      )}
      <FeeComparison pool={pool} />
      <Journey arrived={pool.status === "AT_LOCKER"} merchant={pool.merchantName} locker={locker?.name ?? "Smart Locker"} />
      <div className={`relative rounded-2xl border-2 p-4 ${pool.status === "AT_LOCKER" ? "border-brand-deep bg-[#fff7f1]" : "border-edge"}`}>
        {pool.status === "AT_LOCKER" && <Confetti />}
        <div className="flex items-center justify-between gap-2">
          <p className="text-[16px] font-extrabold">{locker?.name ?? "Smart Locker"}</p>
          <Badge tone="SIMULATED">SIMULATED LOCKER</Badge>
        </div>
        {pool.status === "AT_LOCKER" ? (
          <>
            <p className="mt-3 text-[15px] text-ink-2">Your PIN</p>
            <p data-testid="locker-pin" className="text-[52px] font-extrabold leading-none tracking-[0.12em] tabular-nums">{pool.lockerPin}</p>
          </>
        ) : (
          <>
            <p className="mt-2 text-[15px] text-ink-2">Your PIN appears when the order reaches the locker.</p>
            <button
              type="button" disabled={busy !== null} onClick={() => void actions.arrive(pool.id)}
              className="mt-3 w-full rounded-xl bg-ink px-4 py-3 text-[16px] font-bold text-white disabled:opacity-50"
            >
              Simulate arrival
            </button>
          </>
        )}
      </div>
      <p className="flex flex-wrap items-center gap-2 text-[14px] text-ink-2">
        Order <b className="text-ink" data-testid="order-id">{pool.swiggyOrderId}</b>
        {simulatedOrder && <Badge tone="SIMULATED">SIMULATED ORDER</Badge>}
      </p>
      <PoolSplit pool={pool} />
    </>
  );
}
