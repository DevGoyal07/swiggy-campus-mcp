import { addProtocol, Map as StreetMap, Marker, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { PMTiles, Protocol } from "pmtiles";
import { useEffect, useRef, useState } from "react";
import { actions, useCampus } from "../../lib/client/store";
import { CITY_VENUES, cityVenueNear, GATES, leaveBy, stepRider, Streets, toLngLat, turnTo, type GateId, type Rider, type Travel } from "../../lib/ride/city";
import { readRideInput } from "../../lib/ride/ride-input";
import { createAvatar } from "./avatar-layer";
import { cityStyle } from "./city-style";
import { cityHud } from "./city-hud";

const PITCH = 60;
const VIEW = { DRIVE: { zoom: 19.15, ahead: 30 }, WALK: { zoom: 19.7, ahead: 17 } };
const BOOST_ZOOM_OUT = 0.35;
const HUD_SECONDS = 0.1;
const NAMED_PINS = 4;

/** Everything the map needs, read once from the app itself and then kept in memory. */
interface City {
  streets: Streets;
  /** x, y and size of each tree, one after another. */
  trees: number[];
}
let files: Promise<City> | undefined;
const loadCity = () =>
  (files ??= (async () => {
    const read = async (name: string) => {
      const res = await fetch(`/city/${name}`);
      if (!res.ok) throw new Error(`The city map file ${name} is missing.`);
      return res;
    };
    const [tiles, { lines, trees }] = await Promise.all([read("chennai.pmtiles").then((r) => r.arrayBuffer()), read("roads.json").then((r) => r.json() as Promise<{ lines: number[][]; trees: number[] }>)]);
    setWorkerUrl(new URL("/city/maplibre-gl-worker.mjs", window.location.href).href);
    const protocol = new Protocol();
    protocol.add(new PMTiles({ getKey: () => "chennai", getBytes: async (at, length) => ({ data: tiles.slice(at, at + length) }) }));
    addProtocol("pmtiles", protocol.tile);
    return { streets: new Streets(lines), trees };
  })().catch((error: unknown) => {
    files = undefined; // Allows another try.
    throw error;
  }));

const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));
const degrees = (radians: number) => (radians * 180) / Math.PI;

function pin(className: string, name: string): HTMLElement {
  const el = document.createElement("div");
  el.className = className;
  const text = document.createElement("span");
  text.textContent = name;
  el.append(text);
  return el;
}

/** Real Chennai streets around the campus, drawn from a map stored with the app. Never asks for anything online. */
export default function CityWorld({ gate, travel }: { gate: GateId; travel: Travel }) {
  const box = useRef<HTMLDivElement>(null);
  const mode = useRef(travel);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => void (mode.current = travel), [travel]);

  useEffect(() => {
    let closed = false;
    let stop = () => {};
    const start = ({ streets, trees }: City) => {
      if (closed || !box.current) return;
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const rider: Rider = leaveBy(gate, streets);
      const view = { bearing: rider.heading, zoom: calm ? VIEW[mode.current].zoom : 16.2, pitch: calm ? PITCH : 35, ahead: 0 };
      const map = new StreetMap({
        container: box.current, style: cityStyle("pmtiles://chennai"), center: toLngLat(rider), bearing: degrees(view.bearing), zoom: view.zoom, pitch: view.pitch,
        interactive: false, attributionControl: false, fadeDuration: 150, maxPitch: 70, canvasContextAttributes: { antialias: true },
      });
      map.on("error", (event) => console.error("City map:", event.error?.message ?? event));
      const avatar = createAvatar(trees);
      const pins = CITY_VENUES.map((v) => {
        const el = pin(`city-pin city-pin-${v.kind.toLowerCase()}`, v.name);
        new Marker({ element: el, anchor: "bottom" }).setLngLat([v.lng, v.lat]).addTo(map);
        return { v, el };
      });
      for (const g of GATES) new Marker({ element: pin("city-gate", g.name), anchor: "bottom" }).setLngLat([g.lng, g.lat]).addTo(map);

      let frame = 0;
      let last = 0;
      let sinceHud = HUD_SECONDS;
      const tick = (now: number) => {
        frame = requestAnimationFrame(tick);
        const dt = last ? Math.min(0.25, (now - last) / 1000) : 0;
        last = now;
        const input = readRideInput();
        const how = mode.current;
        stepRider(rider, input, how, streets, dt);
        const wanted = VIEW[how];
        const boosting = !calm && input.boost && rider.speed > 1;
        view.bearing += turnTo(view.bearing, rider.heading) * (calm ? 1 : 1 - Math.exp(-4.5 * dt));
        view.zoom = calm ? wanted.zoom : ease(view.zoom, wanted.zoom - (boosting ? BOOST_ZOOM_OUT : 0), 2, dt);
        view.pitch = calm ? PITCH : ease(view.pitch, PITCH, 2, dt);
        view.ahead = ease(view.ahead, wanted.ahead, 3, dt);
        avatar.pose(rider, how, input.steer, dt, calm);
        map.jumpTo({
          center: toLngLat({ x: rider.x + Math.sin(view.bearing) * view.ahead, y: rider.y + Math.cos(view.bearing) * view.ahead }),
          bearing: degrees(view.bearing), zoom: view.zoom, pitch: view.pitch,
        });
        map.redraw(); // Map and rider are drawn from the same moment, so they never drift apart.

        const was = useCampus.getState().near;
        const near = cityVenueNear(rider, was)?.venueId ?? null;
        if (near !== was) actions.arriveInCity(near);

        sinceHud += dt;
        if (sinceHud < HUD_SECONDS) return;
        sinceHud = 0;
        const away = pins.map((p) => ({ ...p, meters: Math.hypot(p.v.x - rider.x, p.v.y - rider.y) })).sort((a, b) => a.meters - b.meters);
        away.forEach(({ el, v }, i) => {
          el.dataset.named = String(i < NAMED_PINS);
          el.dataset.near = String(v.venueId === near);
        });
        away.slice(0, cityHud.rows.length).forEach(({ v, meters }, i) => {
          const row = cityHud.rows[i];
          if (!row) return;
          const [arrow, name, distance] = [...row.children] as HTMLElement[];
          arrow!.style.transform = `rotate(${degrees(turnTo(view.bearing, Math.atan2(v.x - rider.x, v.y - rider.y))).toFixed(0)}deg)`;
          if (name!.textContent !== v.name) name!.textContent = v.name;
          distance!.textContent = meters < 1000 ? `${Math.round(meters / 10) * 10} m` : `${(meters / 1000).toFixed(1)} km`;
        });
        cityHud.me?.setAttribute("transform", `translate(${rider.x.toFixed(0)} ${(-rider.y).toFixed(0)}) rotate(${degrees(rider.heading).toFixed(0)})`);
        if (cityHud.region) Object.assign(cityHud.region.dataset, { x: rider.x.toFixed(1), y: rider.y.toFixed(1), heading: rider.heading.toFixed(3) });
      };
      map.once("load", () => {
        map.addLayer(avatar.trees, "street-names");
        map.addLayer(avatar.rider);
        frame = requestAnimationFrame(tick);
        map.once("idle", () => void (cityHud.region && (cityHud.region.dataset.ready = "true")));
        setReady(true);
      });
      stop = () => {
        cancelAnimationFrame(frame);
        map.remove();
        if (cityHud.region) delete cityHud.region.dataset.ready; // The next gate's map has to load first.
      };
    };
    loadCity().then(start).catch((error: unknown) => {
      console.error(error);
      if (!closed) setFailed(true);
    });
    return () => {
      closed = true;
      stop();
    };
  }, [gate]);

  if (failed) return <p className="grid h-full place-items-center p-6 text-center text-[18px] font-bold">The city map cannot run in this browser. Tour and Ride still work.</p>;
  return (
    <div className={`h-full transition-opacity duration-500 ${ready ? "opacity-100" : "opacity-0"}`}>
      <div ref={box} data-testid="city-map" className="h-full w-full" />
    </div>
  );
}
