/** A person's initial, in a colour that stays the same wherever they appear. */
const COLOURS = ["bg-[#c73e00]", "bg-[#1d4ed8]", "bg-[#0c7a50]", "bg-[#5b2bc4]", "bg-[#9d174d]", "bg-[#0f5f75]"];

export function Avatar({ id, name }: { id: string; name: string }) {
  const colour = COLOURS[[...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % COLOURS.length];
  return <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-full text-[15px] font-bold text-white ${colour}`}>{name[0]}</span>;
}
