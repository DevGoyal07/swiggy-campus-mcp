/**
 * Page elements the 3D loop moves directly. Going through React would re-render the overlay
 * on every frame. No 3D imports here: this file is in the first page load.
 */
export const MAX_LABELS = 4;
export const hud: { region: HTMLElement | null; bike: SVGGElement | null; labels: (HTMLElement | null)[] } = { region: null, bike: null, labels: [] };
