import { useCampus } from "../../lib/client/store";
import { Badge } from "../Badge";

/** The last few tool calls, so viewers can see an approach reach Swiggy MCP. */
export function LatestCalls() {
  const calls = useCampus((s) => s.calls);
  return (
    <section aria-label="Latest Swiggy MCP calls" className="w-[440px] max-w-full rounded-2xl bg-[#171a21] px-4 py-3 text-white max-lg:hidden">
      <h2 className="text-[15px] font-bold">Swiggy MCP calls</h2>
      {calls.length === 0 && <p className="mt-1 text-[14px] text-[#c3c6d1]">Ride up to a restaurant to call Swiggy.</p>}
      <ul className="mt-1 font-mono text-[14px]">
        {calls.slice(0, 4).map((c) => (
          <li key={c.id} className="flex items-center gap-2.5 py-1">
            <span className="font-bold text-[#ffa873]">[{c.server}]</span>
            <span className="min-w-0 flex-1 truncate">{c.tool}</span>
            <Badge tone={c.status === "OK" ? "LIVE" : c.status}>{c.status}</Badge>
          </li>
        ))}
      </ul>
    </section>
  );
}
