import { Plus } from "lucide-react";
import { rupees } from "../../lib/client/format";
import { actions, useCampus } from "../../lib/client/store";
import type { PoolView } from "../../lib/client/types";
import { Badge } from "../Badge";
import { Avatar } from "./Avatar";

/** Who ordered what, and who owes what. The amounts are the ones the ledger settles. */
export function PoolSplit({ pool, canAdd = false }: { pool: PoolView; canAdd?: boolean }) {
  const myId = useCampus((s) => s.campus?.student.id);
  const mates = useCampus((s) => s.campus?.orderMates);
  const justJoined = useCampus((s) => s.justJoined);
  const { split } = pool;
  const settled = pool.status === "DISPATCHED" || pool.status === "AT_LOCKER";
  if (!split.shares.length) return null;
  return (
    <section aria-label="Split the bill">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[16px] font-extrabold">Split the bill</h3>
        <Badge tone="SIMULATED">SIMULATED SPLIT</Badge>
      </div>
      <ul aria-label="People in this pool" className="mt-1 divide-y divide-[#e6e6ee]">
        {split.shares.map((share) => {
          const m = pool.members.find((member) => member.studentId === share.studentId)!;
          const me = m.studentId === myId;
          const isNew = justJoined.includes(`${pool.id}:${m.studentId}`);
          return (
            <li key={m.studentId} className={`-mx-2 flex items-start gap-3 px-2 py-2.5 transition-colors duration-700 ${isNew ? "animate-[fade-in_300ms_ease-out] bg-[#e0f4e9]" : ""}`}>
              <Avatar id={m.studentId} name={m.name} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 text-[15px] font-bold">{me ? "You" : isNew ? `${m.name} joined` : m.name}{m.simulated && <Badge tone="SIMULATED">SIMULATED JOIN</Badge>}</p>
                <dl className="mt-0.5 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 text-[14px] leading-snug text-ink-2 tabular-nums">
                  {m.items.map((i) => (
                    <div key={`${i.skuId}:${i.unitPricePaise}`} className="contents"><dt>{i.qty > 1 && `${i.qty} × `}{i.name}</dt><dd className="text-right">{rupees(i.subtotalPaise)}</dd></div>
                  ))}
                  <dt>Pool fee share</dt><dd className="text-right">{rupees(share.feePaise)}</dd>
                </dl>
                <div className="mt-1 flex items-center justify-between gap-3">
                  {canAdd && (me || mates?.some((mate) => mate.id === m.studentId)) ? (
                    <button
                      type="button" aria-label={me ? "Add more dishes for you" : `Add dishes as ${m.name}`} className="flex items-center gap-1 text-[14px] font-bold text-[#c73e00]"
                      onClick={() => actions.openPicker({ merchantId: pool.merchantId, merchantName: pool.merchantName, poolId: pool.id, ...(!me && { mateId: m.studentId, mateName: m.name }) })}
                    >
                      <Plus size={14} aria-hidden />Add dish
                    </button>
                  ) : <span />}
                  <p className="text-[14px] text-ink-2">{settled ? "paid" : me ? "owe" : "owes"} <b data-testid={`owes-${m.studentId}`} className="text-[16px] font-extrabold text-ink tabular-nums">{rupees(share.owesPaise)}</b></p>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <dl data-testid="split-total" className="grid grid-cols-[1fr_auto] gap-y-1 border-t-2 border-ink pt-2.5 text-[14px] text-ink-2 tabular-nums">
        <dt>Food</dt><dd className="text-right">{rupees(split.foodPaise)}</dd>
        <dt>Pool fee, {rupees(split.shares[0]!.feePaise)} × {split.shares.length}</dt><dd className="text-right">{rupees(split.feesPaise)}</dd>
        <dt className="font-extrabold text-ink">{settled ? "Everyone paid" : "Everyone owes"}</dt><dd className="text-right font-extrabold text-ink">{rupees(split.owedPaise)}</dd>
        {split.subsidyPaise > 0 && <><dt>Rest of the bill, modeled subsidy</dt><dd className="text-right">{rupees(split.subsidyPaise)}</dd></>}
      </dl>
    </section>
  );
}
