import { useState, type PointerEvent } from "react";
import { touch } from "../../lib/ride/ride-input";

const REACH = 48;
const Key = ({ children }: { children: string }) => <kbd className="rounded-md bg-soft px-2 py-0.5 font-sans text-[14px] font-bold text-ink">{children}</kbd>;

/** Key hints on a computer; a joystick and boost button on touch screens. */
export function RideControls() {
  return (
    <>
      <p className="flex flex-wrap items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-[14px] font-semibold text-ink-2 shadow-card pointer-coarse:hidden">
        <Key>W A S D</Key> or <Key>Arrows</Key> to ride, <Key>Shift</Key> to boost
      </p>
      <div className="hidden w-full items-end justify-between pointer-coarse:flex">
        <Joystick />
        <button
          type="button" onPointerDown={() => void (touch.boost = true)} onPointerUp={() => void (touch.boost = false)} onPointerCancel={() => void (touch.boost = false)} onPointerLeave={() => void (touch.boost = false)}
          className="size-24 touch-none select-none rounded-full bg-brand-deep text-[18px] font-extrabold text-white shadow-card active:bg-[#e64a00]"
        >
          Boost
        </button>
      </div>
    </>
  );
}

function Joystick() {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = event.currentTarget.getBoundingClientRect();
    const [dx, dy] = [event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2];
    const k = Math.min(1, REACH / (Math.hypot(dx, dy) || 1));
    setKnob({ x: dx * k, y: dy * k });
    touch.steer = (dx * k) / REACH;
    touch.throttle = (-dy * k) / REACH;
  };
  const release = () => {
    setKnob({ x: 0, y: 0 });
    touch.steer = touch.throttle = 0;
  };
  return (
    <div
      role="application" aria-label="Joystick" onPointerMove={move} onPointerUp={release} onPointerCancel={release}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        move(event);
      }}
      className="grid size-36 touch-none select-none place-items-center rounded-full bg-white/80 shadow-card"
    >
      <span className="size-16 rounded-full bg-ink-2" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}
