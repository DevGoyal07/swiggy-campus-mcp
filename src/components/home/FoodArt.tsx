import type { ReactNode } from "react";
import type { CravingId } from "../../lib/client/cravings";

const Plate = ({ children }: { children?: ReactNode }) => (
  <>
    <circle cx="50" cy="50" r="47" fill="#fff" stroke="#e3e0da" strokeWidth="2" />
    <circle cx="50" cy="50" r="36" fill="#f6f3ee" />
    {children}
  </>
);
const grains = Array.from({ length: 34 }, (_, i) => ({ x: 50 + Math.cos(i * 2.4) * (5 + i * 0.78), y: 50 + Math.sin(i * 2.4) * (5 + i * 0.78), turn: i * 47 }));

const ART: Record<CravingId | "basket" | "table", ReactNode> = {
  biryani: (
    <Plate>
      <circle cx="50" cy="50" r="33" fill="#eeb03a" />
      {grains.map((g, i) => <ellipse key={i} cx={g.x} cy={g.y} rx="4.2" ry="1.4" transform={`rotate(${g.turn} ${g.x} ${g.y})`} fill={i % 4 ? "#fbdc8a" : "#d9772b"} />)}
      <path d="M30 45q10-13 24-6 8 5 3 13-12 9-25 4-6-4-2-11Z" fill="#a4501f" /><path d="M35 46q8-8 17-4" stroke="#d08044" strokeWidth="3" strokeLinecap="round" fill="none" />
      <ellipse cx="65" cy="62" rx="10" ry="8" fill="#fff" /><circle cx="65" cy="62" r="4.6" fill="#f5a623" />
      <path d="M63 34q8-6 11 2-6 6-11-2ZM36 69q-9 2-9-6 8-3 9 6Z" fill="#4f9a45" />
    </Plate>
  ),
  shawarma: (
    <Plate>
      <g transform="rotate(38 50 50)">
        <rect x="33" y="10" width="34" height="78" rx="16" fill="#e9bf86" /><path d="M37 22q13-12 26 0" stroke="#c88f4d" strokeWidth="3" fill="none" />
        <circle cx="42" cy="20" r="5" fill="#a4501f" /><circle cx="52" cy="16" r="5" fill="#c9652c" /><circle cx="59" cy="21" r="4" fill="#d9382e" /><path d="M36 26q7-6 13 0t14-1" stroke="#5aa548" strokeWidth="4" fill="none" />
        <path d="M33 50h34v24a14 14 0 0 1-14 14H47a14 14 0 0 1-14-14Z" fill="#cfd6dd" /><path d="m33 50 8 6 9-6 9 6 8-6v8H33Z" fill="#e7ecf0" />
      </g>
    </Plate>
  ),
  dosa: (
    <Plate>
      <g transform="rotate(-24 50 50)">
        <rect x="8" y="36" width="84" height="23" rx="11.5" fill="#d8923f" /><path d="M15 42h62M22 52h58" stroke="#b76d22" strokeWidth="2.6" strokeLinecap="round" /><ellipse cx="89" cy="47.500" rx="4" ry="9" fill="#a85f1c" />
      </g>
      <circle cx="35" cy="73" r="11" fill="#cfd6dd" /><circle cx="35" cy="73" r="8.500" fill="#f4f5ea" /><circle cx="60" cy="74" r="11" fill="#cfd6dd" /><circle cx="60" cy="74" r="8.500" fill="#dc6b2f" />
    </Plate>
  ),
  coffee: (
    <>
      <circle cx="50" cy="50" r="47" fill="#f7e6d4" />
      <path d="M58 6 50 46" stroke="#ff5200" strokeWidth="5" strokeLinecap="round" /><path d="M29 24h42l-6 62a6 6 0 0 1-6 5H41a6 6 0 0 1-6-5Z" fill="#fff" />
      <path d="M31.500 36h37l-4.600 49a4 4 0 0 1-4 4H40a4 4 0 0 1-4-4Z" fill="#8a5433" /><path d="M31.500 36h37l-1.400 15q-9 6-18 0t-16 2Z" fill="#e6c6a3" />
      <rect x="40" y="42" width="10" height="10" rx="2" fill="#fff" opacity=".7" transform="rotate(14 45 47)" /><rect x="53" y="49" width="10" height="10" rx="2" fill="#fff" opacity=".55" transform="rotate(-12 58 54)" /><rect x="26" y="20" width="48" height="6" rx="3" fill="#d9e1e7" />
    </>
  ),
  energy: (
    <>
      <circle cx="50" cy="50" r="47" fill="#dbe9f8" />
      <path d="M34 18h32l4 8v50l-4 8H34l-4-8V26Z" fill="#1f4fa3" /><path d="M34 18h32l2 5H32ZM32 79h36l-2 5H34Z" fill="#cdd5dd" /><path d="M30 34h40v30H30Z" fill="#e8edf2" />
      <path d="M54 31 39 53h10l-4 17 17-24H51Z" fill="#ff5200" /><path d="M35 26v50" stroke="#fff" strokeWidth="3" opacity=".35" />
    </>
  ),
  maggi: (
    <>
      <circle cx="50" cy="50" r="47" fill="#d9472f" /><circle cx="50" cy="50" r="39" fill="#b5341f" /><circle cx="50" cy="50" r="36" fill="#f0b541" />
      {[26, 34, 42, 50, 58, 66, 74].map((y, i) => <path key={y} d={`M${18 + Math.abs(50 - y) * 0.5} ${y}q7-7 14 0t14 0 14 0 ${14 - Math.abs(50 - y) * 0.45} 0`} stroke={i % 2 ? "#ffe29a" : "#fbd06c"} strokeWidth="4.600" strokeLinecap="round" fill="none" />)}
      {[[38, 36], [60, 44], [45, 61], [64, 63]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="3.600" fill="#4f9a45" />)}<rect x="50" y="30" width="8" height="5" rx="1.500" fill="#e2692c" /><rect x="33" y="50" width="8" height="5" rx="1.500" fill="#e2692c" />
    </>
  ),
  chips: (
    <>
      <circle cx="50" cy="50" r="47" fill="#fde9b4" />
      <path d="m29 16 5 4 5-4 5 4 6-4 6 4 5-4 5 4 5-4 3 64-5 5-5-4-5 4-5-4-4 4-4-4-5 4-5-4-5 4-5-5Z" fill="#ffc21a" /><path d="M27 36h46l1.500 26H25.500Z" fill="#d9382e" />
      <ellipse cx="44" cy="50" rx="11" ry="8" fill="#f7cf62" transform="rotate(-18 44 50)" /><ellipse cx="57" cy="50" rx="11" ry="8" fill="#fbdc82" transform="rotate(22 57 50)" /><path d="M39 51q5-4 10-1M53 47q5 1 8 5" stroke="#d99a2b" strokeWidth="1.800" fill="none" />
    </>
  ),
  basket: (
    <>
      <path d="M26 48q4-38 24-38t24 38" stroke="#2f6b4f" strokeWidth="5" fill="none" />
      <rect x="26" y="24" width="15" height="34" rx="4" fill="#fff" stroke="#dfe5ea" /><rect x="29" y="17" width="9" height="9" rx="2" fill="#2f8f5b" /><rect x="43" y="22" width="15" height="36" rx="3" fill="#1f4fa3" /><path d="m52 28-6 11h5l-2 9 7-13h-5Z" fill="#ff5200" />
      <path d="M60 30q16-8 18 4l-4 26H60Z" fill="#ffc21a" /><path d="M60 40h16l-2 10H60Z" fill="#d9382e" />
      <path d="M12 50h76l-8 38a6 6 0 0 1-6 5H26a6 6 0 0 1-6-5Z" fill="#e79a3b" /><path d="M12 50h76l-1.700 8H13.700Z" fill="#c97a1e" /><path d="M30 62l3 26M43 62l1 26M57 62l-1 26M70 62l-3 26M17 70h66M19 80h62" stroke="#c97a1e" strokeWidth="2.600" />
    </>
  ),
  table: (
    <>
      <circle cx="50" cy="50" r="40" fill="#5f7c86" /><circle cx="50" cy="50" r="29" fill="#6f8f9a" /><circle cx="50" cy="50" r="29" fill="none" stroke="#8eaab3" strokeWidth="1.500" />
      <path d="m36 30 28 8-10 36-28-8Z" fill="#fbf6ee" /><path d="m36 30 28 8-2.500 9-28-8Z" fill="#eadfce" />
      <g stroke="#b88b4a" strokeWidth="3.400" strokeLinecap="round" fill="none"><path d="M44 72 54 34M50 32l-1.500 9q4 5 8 2l3-8M55 33l-2 8" /><path d="M56 74 62 50" /></g><ellipse cx="64" cy="43" rx="4.600" ry="8" transform="rotate(14 64 43)" fill="#c99b58" />
    </>
  ),
};

/** Simple drawings made for this project: no stock photos and nothing to download. */
export const FoodArt = ({ id, className }: { id: keyof typeof ART; className?: string }) => <svg viewBox="0 0 100 100" aria-hidden className={className}>{ART[id]}</svg>;

const ART_WORDS: [RegExp, keyof typeof ART][] = [
  [/shawarma|roll|wrap/i, "shawarma"], [/biryani|rice|meal/i, "biryani"], [/dosa|idl|uttapam/i, "dosa"], [/coffee|latte|frapp/i, "coffee"],
  [/red bull|energy|monster|sting/i, "energy"], [/maggi|noodle/i, "maggi"], [/chips|lay|kurkure|crisps/i, "chips"],
];
/** A drawing that suits a dish. It is an illustration, never a photo of the item. */
export const artFor = (name: string): keyof typeof ART => ART_WORDS.find(([words]) => words.test(name))?.[1] ?? "table";
