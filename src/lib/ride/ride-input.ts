import { useEffect } from "react";
import { keepOnRoad, SPAWN, type Point } from "./world-layout";

export interface RideInput {
  /** -1 brake or reverse, 1 forward. */
  throttle: number;
  /** -1 left, 1 right. */
  steer: number;
  boost: boolean;
}
export interface BikeState extends Point {
  /** Radians. Forward is (sin heading, cos heading). */
  heading: number;
  speed: number;
}

const TOP_SPEED = 18;
const BOOST_SPEED = 30;
const REVERSE_SPEED = 6;
const STEP = 1 / 60;
/** Longest stretch simulated at once, so returning to a hidden tab does not teleport the bike. */
const MAX_CATCH_UP = 0.25;

export const spawnBike = (): BikeState => ({ ...SPAWN, speed: 0 });
const toward = (value: number, goal: number, by: number) => (value < goal ? Math.min(goal, value + by) : Math.max(goal, value - by));

/** Moves the bike. Small fixed steps make the ride the same at any frame rate. */
export function stepBike(bike: BikeState, input: RideInput, seconds: number): void {
  for (let left = Math.min(seconds, MAX_CATCH_UP); left > 1e-6; left -= STEP) {
    const dt = Math.min(STEP, left);
    const goal = input.throttle > 0 ? input.throttle * (input.boost ? BOOST_SPEED : TOP_SPEED) : input.throttle * REVERSE_SPEED;
    const braking = input.throttle !== 0 && Math.sign(input.throttle) !== Math.sign(bike.speed);
    bike.speed = toward(bike.speed, goal, (braking ? 34 : input.throttle ? 15 : 11) * dt);
    // No turning on the spot, and gentler turns at speed.
    const grip = Math.min(1, Math.abs(bike.speed) / 5) / (1 + Math.abs(bike.speed) / 40);
    bike.heading -= input.steer * Math.sign(bike.speed) * 2.1 * grip * dt;
    const wanted = { x: bike.x + Math.sin(bike.heading) * bike.speed * dt, z: bike.z + Math.cos(bike.heading) * bike.speed * dt };
    const kept = keepOnRoad(wanted);
    if (kept !== wanted) bike.speed *= 1 - 2.5 * dt; // Rubbing along the verge slows the bike.
    [bike.x, bike.z] = [kept.x, kept.z];
  }
}

const KEYS: Record<string, "up" | "down" | "left" | "right" | "boost"> = {
  KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right", ShiftLeft: "boost", ShiftRight: "boost",
};
const held = new Set<string>();
/** Set by the on-screen joystick and boost button. */
export const touch: RideInput = { throttle: 0, steer: 0, boost: false };

const axis = (minus: string, plus: string) => Number(held.has(plus)) - Number(held.has(minus));
export const readRideInput = (): RideInput => ({
  throttle: axis("down", "up") || touch.throttle, steer: axis("left", "right") || touch.steer, boost: held.has("boost") || touch.boost,
});

export function releaseControls(): void {
  held.clear();
  Object.assign(touch, { throttle: 0, steer: 0, boost: false });
}

/** Listens for keys while riding. Pausing also lets go of everything, so the bike never runs away behind a dialog. */
export function useRideInput(paused: boolean): void {
  useEffect(() => {
    if (paused) return;
    const onKey = (event: KeyboardEvent) => {
      const key = KEYS[event.code];
      if (!key) return;
      if (event.type === "keyup") held.delete(key);
      else if (!event.ctrlKey && !event.metaKey && !event.altKey) held.add(key);
      if (event.code.startsWith("Arrow")) event.preventDefault(); // Do not scroll the page.
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", releaseControls);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", releaseControls);
      releaseControls();
    };
  }, [paused]);
}
