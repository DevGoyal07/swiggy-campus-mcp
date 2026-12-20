const COLORS = ["#ff5200", "#fc8019", "#1ba672", "#ffbd00", "#5b2bc4"];
const PIECES = Array.from({ length: 46 }, (_, i) => {
  const angle = (i / 46) * Math.PI * 2;
  const reach = 90 + ((i * 37) % 11) * 13;
  return { color: COLORS[i % COLORS.length], dx: Math.cos(angle) * reach * 1.25, dy: Math.sin(angle) * reach - 30 + ((i * 13) % 5) * 12, spin: 160 + ((i * 53) % 9) * 50, delay: (i % 6) * 25 };
});

/** One short burst when the order arrives. */
export function Confetti() {
  return (
    <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 z-10 motion-reduce:hidden">
      {PIECES.map(({ color, dx, dy, spin, delay }, i) => (
        <span
          key={i} className="absolute h-2.5 w-1.5 animate-[confetti_1500ms_cubic-bezier(0.15,0.7,0.4,1)_forwards] rounded-[2px] opacity-0"
          style={{ background: color, animationDelay: `${delay}ms`, "--dx": `${dx.toFixed(0)}px`, "--dy": `${dy.toFixed(0)}px`, "--spin": `${spin}deg` } as React.CSSProperties}
        />
      ))}
    </div>
  );
}
