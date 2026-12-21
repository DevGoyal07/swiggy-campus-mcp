import { MapPin } from "lucide-react";
import Link from "next/link";
import { canLogIn } from "../lib/client/format";
import { actions, useCampus } from "../lib/client/store";
import type { Scenario } from "../lib/client/types";
import { Badge } from "./Badge";
import { Brand } from "./Brand";

const SCENARIOS: { id: Scenario; label: string }[] = [
  { id: "POST_LAB_LUNCH", label: "Post-lab lunch" },
  { id: "QUIZ_NIGHT", label: "Quiz night" },
  { id: "DINEOUT_PLAN", label: "Dineout plan" },
];
const SERVERS = [["food", "Food"], ["im", "Instamart"], ["dineout", "Dineout"]] as const;

export function TopBar() {
  const scenario = useCampus((s) => s.campus?.context.scenario);
  const student = useCampus((s) => s.campus?.student);
  const status = useCampus((s) => s.status);
  const busy = useCampus((s) => s.busy);

  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-white px-5 min-[1700px]:gap-x-6 py-3 shadow-card">
      <h1><Link href="/home"><Brand /></Link></h1>
      <p className="flex items-center gap-1.5 text-[15px] font-semibold text-ink-2 max-[1600px]:hidden">
        <MapPin size={18} className="text-brand-deep" aria-hidden /> Taramani IIT Gate Rd
      </p>
      <div role="group" aria-label="Campus scenario" className="flex rounded-full bg-soft p-1">
        {SCENARIOS.map(({ id, label }) => (
          <button
            key={id} type="button" aria-pressed={scenario === id} disabled={busy === "scenario"} onClick={() => void actions.setScenario(id)}
            className="rounded-full px-3 py-1.5 text-[15px] min-[1700px]:px-4 font-semibold text-ink-2 transition-colors aria-pressed:bg-ink aria-pressed:text-white"
          >
            {label}
          </button>
        ))}
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-3 text-[15px]">
        {status && (
          <>
            <ul aria-label="Swiggy MCP tools" className="flex gap-3 font-semibold text-ink-2">
              {SERVERS.map(([id, label]) => (
                <li key={id}>{label} <b className="text-ink">{status.servers[id].toolCount}</b></li>
              ))}
              <li className="font-medium text-ink-3">MCP tools</li>
            </ul>
            {status.mode === "LIVE" ? <Badge tone="LIVE" /> : <Badge tone="REPLAYED">REPLAYED DATA</Badge>}
            {!status.replayOnly && !status.servers.food.connected && canLogIn() && (
              <a href="/api/auth/connect/food" className="font-bold text-ink underline underline-offset-4">Log in to Swiggy</a>
            )}
          </>
        )}
        <span className="rounded-md bg-ink px-2 py-0.5 text-[13px] font-bold leading-5 text-white">CONCEPT PROTOTYPE</span>
        {student && (
          <span title={student.name} aria-label={`Signed in as ${student.name}`} className="grid size-9 place-items-center rounded-full bg-ink-2 text-[15px] font-bold text-white">
            {student.name[0]}
          </span>
        )}
      </div>
    </header>
  );
}
