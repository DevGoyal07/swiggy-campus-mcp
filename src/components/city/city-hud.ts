/** Page elements the map loop moves directly, so the overlay is not re-rendered on every frame. */
export const NEARBY = 4;
export const cityHud: { region: HTMLElement | null; me: SVGGElement | null; rows: (HTMLElement | null)[] } = { region: null, me: null, rows: Array<null>(NEARBY).fill(null) };
