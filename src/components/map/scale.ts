/** ride-world.json units to scene units. */
const SCALE = 0.05;
export const toScene = (xy: number[]): [number, number, number] => [xy[0]! * SCALE, 0, xy[1]! * SCALE];
