import { BellRing } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { actions, useCampus } from "../../lib/client/store";
import type { PoolView } from "../../lib/client/types";
import { Badge } from "../Badge";
import { Avatar } from "./Avatar";

/** One tap invites someone you have ordered with before. No real notification is sent. */
export function PastOrderMates({ pool }: { pool: PoolView }) {
  const mates = useCampus(useShallow((s) => (s.campus?.orderMates ?? []).filter((m) => !pool.members.some((p) => p.studentId === m.id && p.paymentStatus === "PAID_LOCKED"))));
  const hostels = useCampus((s) => s.campus?.context.hostels);
  const invited = useCampus((s) => s.invited);
  const me = useCampus((s) => s.campus?.student.name);
  if (!mates.length) return null;
  return (
    <div>
      <h3 className="text-[16px] font-extrabold">Past order-mates</h3>
      <ul className="mt-2 flex flex-col gap-2.5">
        {mates.map((mate) => {
          const pending = invited.includes(`${pool.id}:${mate.id}`);
          if (pending) {
            return (
              <li key={mate.id} role="status" className="flex animate-[fade-in_200ms_ease-out] items-center gap-3 rounded-2xl bg-soft p-2.5">
                <Avatar id={mate.id} name={mate.name} />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-bold"><BellRing size={15} aria-hidden />Notified {mate.name}<Badge tone="SIMULATED">SIMULATED NOTIFICATION</Badge></p>
                  <p className="mt-0.5 text-[14px] leading-snug text-ink-2">“{me} is ordering from {pool.merchantName}. Join in?”</p>
                </div>
              </li>
            );
          }
          return (
            <li key={mate.id} className="flex items-center gap-3">
              <Avatar id={mate.id} name={mate.name} />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold">{mate.name}</p>
                <p className="text-[14px] text-ink-3">
                  {mate.canJoinYourPools ? `${mate.sharedOrdersCount} orders together, usually ${mate.usualCravingTag}` : `Lives in ${hostels?.find((h) => h.id === mate.hostelId)?.name ?? "another hostel"}, so can't share this drop`}
                </p>
              </div>
              {mate.canJoinYourPools && (
                <button
                  type="button" aria-label={`Invite ${mate.name}`} onClick={() => void actions.invite(pool.id, mate.id, mate.name)}
                  className="shrink-0 rounded-xl border-2 border-ink px-4 py-1.5 text-[15px] font-bold transition-colors hover:bg-soft"
                >
                  Invite
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
