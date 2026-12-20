import { ChevronRight } from "lucide-react";
import { clockIst } from "../../lib/client/format";
import { useCampus } from "../../lib/client/store";
import { Badge } from "../Badge";

/** One line per Swiggy MCP call, newest first. Payloads were already redacted on the server. */
export function McpWireInspector() {
  const calls = useCampus((s) => s.calls);
  const streamOpen = useCampus((s) => s.streamOpen);
  return (
    <section aria-label="MCP wire inspector" className="flex min-h-[200px] flex-col xl:min-h-0 overflow-hidden rounded-card bg-[#171a21] text-white">
      <div className="flex items-center justify-between px-5 pb-2 pt-3.5">
        <h2 className="text-[16px] font-bold">Swiggy MCP calls</h2>
        <p className="flex items-center gap-2 text-[14px] text-[#c3c6d1]" data-testid="stream-state">
          <span aria-hidden className={`size-2.5 rounded-full ${streamOpen ? "bg-[#34d399]" : "bg-[#fbbf24]"}`} />{streamOpen ? "Streaming" : "Reconnecting"}
        </p>
      </div>
      {calls.length === 0 ? (
        <p className="px-5 py-3 text-[15px] text-[#c3c6d1]">Ask the concierge or point at a restaurant to see its calls here.</p>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 font-mono text-[15px]">
          {calls.map((call) => (
            <li key={call.id}>
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-white/10 [&::-webkit-details-marker]:hidden">
                  <ChevronRight size={16} aria-hidden className="shrink-0 text-[#9a9eac] transition-transform group-open:rotate-90" />
                  <span className="shrink-0 tabular-nums text-[#9a9eac]">{clockIst(call.timestamp)}</span>
                  <span className="w-[84px] shrink-0 font-bold text-[#ffa873]">[{call.server}]</span>
                  <span className="min-w-0 flex-1 truncate">{call.tool} <span className="text-[#9a9eac]">{querySummary(call.args)}</span></span>
                  <span className="shrink-0 tabular-nums text-[#c3c6d1]">{call.latencyMs}ms</span>
                  <Badge tone={call.status === "OK" ? "LIVE" : call.status}>{call.status}</Badge>
                </summary>
                <pre className="mx-2 mb-2 max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-black/40 p-3 text-[14px] leading-relaxed text-[#e3e5ec]">
                  {JSON.stringify({ args: call.args, response: call.response }, null, 2)}
                </pre>
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function querySummary(args: unknown): string {
  const query = (args as { query?: unknown } | null)?.query;
  return typeof query === "string" ? `"${query}"` : "";
}
