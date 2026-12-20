const TONES = {
  SIMULATED: "bg-[#5b2bc4] text-white",
  REPLAYED: "bg-[#1d4ed8] text-white",
  RECORDED: "bg-[#0f5f75] text-white",
  SEEDED: "bg-[#4a5209] text-white",
  LIVE: "bg-[#0c7a50] text-white",
  ERROR: "bg-[#b91c1c] text-white",
  PLACEHOLDER: "bg-[#92400e] text-white",
} as const;

/** Honesty labels: solid fills and 13px bold text, so they stay readable in a 1080p recording. */
export function Badge({ tone, children }: { tone: keyof typeof TONES; children?: string }) {
  return (
    <span data-badge={tone} className={`inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[13px] font-bold leading-5 whitespace-nowrap ${TONES[tone]}`}>
      {children ?? tone}
    </span>
  );
}
