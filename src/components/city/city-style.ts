import type { ExpressionSpecification, FilterSpecification, LayerSpecification, StyleSpecification } from "maplibre-gl";

const FONT = ["Plus Jakarta Sans Variable"];
const NOT_FLYOVER: FilterSpecification = ["!", ["in", "lyover", ["coalesce", ["get", "name"], ""]]];
const is = (key: string, ...values: string[]): FilterSpecification => ["in", ["get", key], ["literal", values]];
/** A width in metres on the ground, so streets keep their real size beside the rider. */
const meters = (m: number): ExpressionSpecification => ["interpolate", ["exponential", 2], ["zoom"], 13, Math.max(0.8, m / 9.3), 20, (m / 9.3) * 128];
const NAME: ExpressionSpecification = ["coalesce", ["get", "name:en"], ["get", "name"]];

const streets: { id: string; filter: FilterSpecification; width: number; color: string; edge: string }[] = [
  { id: "path", filter: is("kind", "path"), width: 2.5, color: "#f3e3cc", edge: "#e3c8a6" },
  { id: "minor", filter: is("kind", "minor_road", "other"), width: 9, color: "#fff8ec", edge: "#dfbd98" },
  { id: "major", filter: is("kind", "major_road", "highway"), width: 17, color: "#ffe3b8", edge: "#d9a066" },
];

const label = (id: string, layer: string, filter: FilterSpecification | undefined, size: number, color: string, extra: object = {}): LayerSpecification => ({
  id, type: "symbol", source: "city", "source-layer": layer, ...(filter && { filter }),
  layout: { "text-field": NAME, "text-font": FONT, "text-size": size, "text-max-width": 8, ...extra },
  paint: { "text-color": color, "text-halo-color": "#fff8ee", "text-halo-width": 2 },
});

/** Chennai at dusk in the app's own colours. No glyphs or sprites, so there is nothing to download. */
export const cityStyle = (url: string): StyleSpecification => ({
  version: 8,
  sources: { city: { type: "vector", url } },
  light: { anchor: "map", color: "#fff1df", intensity: 0.34, position: [1.3, 250, 48] },
  layers: [
    { id: "background", type: "background", paint: { "background-color": "#f1dcc3" } },
    { id: "earth", type: "fill", source: "city", "source-layer": "earth", paint: { "fill-color": "#f1dcc3" } },
    { id: "campus", type: "fill", source: "city", "source-layer": "landuse", filter: is("kind", "university", "college", "school"), paint: { "fill-color": "#e6dcb4" } },
    { id: "green", type: "fill", source: "city", "source-layer": "landuse", filter: is("kind", "park", "national_park", "nature_reserve", "forest", "wood", "grass", "garden", "pitch", "playground", "golf_course", "cemetery", "protected_area", "scrub", "grassland"), paint: { "fill-color": "#bccb8b" } },
    { id: "sand", type: "fill", source: "city", "source-layer": "landuse", filter: is("kind", "beach", "sand"), paint: { "fill-color": "#f8e6ba" } },
    { id: "water", type: "fill", source: "city", "source-layer": "water", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": "#86b9c6" } },
    { id: "rail", type: "line", source: "city", "source-layer": "roads", filter: is("kind", "rail"), paint: { "line-color": "#b79a86", "line-width": meters(3), "line-dasharray": [2, 1] } },
    ...streets.map(({ id, filter, width, edge }): LayerSpecification => ({ id: `${id}-edge`, type: "line", source: "city", "source-layer": "roads", filter, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": edge, "line-width": meters(width + 2) } })),
    ...streets.map(({ id, filter, width, color }): LayerSpecification => ({ id, type: "line", source: "city", "source-layer": "roads", filter, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": color, "line-width": meters(width) } })),
    { id: "centre-line", type: "line", source: "city", "source-layer": "roads", filter: is("kind", "major_road", "highway"), minzoom: 16, paint: { "line-color": "#ffffff", "line-width": meters(0.7), "line-dasharray": [10, 12] } },
    {
      id: "buildings", type: "fill-extrusion", source: "city", "source-layer": "buildings", minzoom: 14, filter: ["!=", ["get", "kind"], "building_part"],
      paint: {
        "fill-extrusion-color": ["match", ["%", ["to-number", ["id"], 0], 5], 0, "#fbe6cd", 1, "#f6d3b0", 2, "#f3c6a0", 3, "#f1dccb", "#eebd9c"],
        "fill-extrusion-height": ["coalesce", ["get", "height"], 8], "fill-extrusion-base": ["coalesce", ["get", "min_height"], 0], "fill-extrusion-opacity": 0.94,
      },
    },
    label("street-names", "roads", ["all", is("kind", "major_road", "minor_road", "highway"), NOT_FLYOVER] as FilterSpecification, 15, "#7a5230", { "symbol-placement": "line", "symbol-spacing": 600, "text-pitch-alignment": "viewport", "text-padding": 60 }),
    label("water-names", "water", undefined, 14, "#1d5f70"),
    label("landmarks", "pois", is("kind", "university", "college", "hospital", "station", "park", "stadium", "place_of_worship", "library", "museum", "mall", "supermarket"), 13, "#6b4a35", { "text-padding": 30 }),
    label("areas", "places", is("kind", "neighbourhood", "locality"), 17, "#4a3426", { "text-letter-spacing": 0.06 }),
  ],
});
