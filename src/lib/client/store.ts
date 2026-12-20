import { create } from "zustand";
import { CITY_VENUES, type GateId } from "../ride/city";
import { SPOTS } from "../ride/world-layout";
import type { AuthReason, CampusEvent, CampusView, ConciergePick, ConciergeReply, DineoutPlan, IngestResult, PoolView, Scenario, StatusView, MapVenue, WireCall } from "./types";

const MAX_CALLS = 60;
const INVITE_TIMEOUT_MS = 8_000;
/** How long "<name> joined" stays on screen. */
const JOINED_MS = 6_000;
/** Time between the lines of the simulated timetable upload, so a viewer can read them. */
const PARSE_STEP_MS = 450;

export type CameraPreset = "overview" | "jamuna" | "locker" | "strip";
/** One dish on its way into a pool. */
export interface CartLine {
  skuId: string;
  name: string;
  pricePaise: number;
  qty: number;
}
export interface Draft {
  vertical: "FOOD" | "INSTAMART";
  merchantId: string;
  merchantName: string;
  lines: CartLine[];
  /** Null until the pool for a new merchant has been created. */
  poolId: string | null;
}
export type ChatEntry = { id: string; role: "user"; text: string } | { id: string; role: "assistant"; reply: ConciergeReply };

interface State {
  campus: CampusView | null;
  pools: PoolView[];
  status: StatusView | null;
  calls: WireCall[];
  streamOpen: boolean;
  loginEnded: boolean;
  error: string | null;
  busy: "chat" | "pay" | "dispatch" | "arrive" | "scenario" | "dineout" | "timetable" | "dishes" | null;
  dineoutOpen: boolean;
  dineoutPlan: DineoutPlan | null;
  dineoutVenueId: string | null;
  /** The restaurant the rider came from, shown first in the planner. */
  dineoutWanted: string | null;
  /** CITY is City Ride, the real streets outside the gates. */
  mode: "TOUR" | "RIDE" | "CITY";
  /** CITY only: the gate the rider left by. */
  gate: GateId;
  /** Counts rides out, so choosing the same gate again starts over at it. */
  rides: number;
  /** RIDE and CITY: the place the rider is at. */
  near: string | null;
  /** Asked on the home screen; sent once the event stream is open, so its tool calls are seen. */
  queuedQuestion: string | null;
  /** The simulated timetable upload: what it found, and how many lines are on screen so far. */
  ingest: { result: IngestResult; shown: number } | null;
  chat: ChatEntry[];
  draft: Draft | null;
  /** The open dish picker. mateId means the dishes are for a simulated friend. */
  picker: { merchantId: string; merchantName: string; poolId: string | null; mateId?: string; mateName?: string } | null;
  activePoolId: string | null;
  /** "poolId:mateId" of friends who were notified (simulated) and have not joined yet. */
  invited: string[];
  /** The same, for friends who joined a moment ago. */
  justJoined: string[];
  camera: CameraPreset;
  activeVenueId: string | null;
  venues: Record<string, MapVenue | "loading" | undefined>;
}

export const useCampus = create<State>(() => ({
  campus: null, pools: [], status: null, calls: [], streamOpen: false, loginEnded: false, error: null, busy: null, chat: [], draft: null,
  activePoolId: null, invited: [], camera: "overview", activeVenueId: null, venues: {},
  dineoutOpen: false, dineoutPlan: null, dineoutVenueId: null, dineoutWanted: null, mode: "TOUR", gate: "main", rides: 0, near: null, queuedQuestion: null, ingest: null, picker: null, justJoined: [],
}));
const { getState: get, setState: set } = useCampus;

async function api<T>(path: string, init?: { method: "POST" | "PATCH"; body?: unknown }): Promise<T> {
  const res = await fetch(path, init && { method: init.method, headers: { "content-type": "application/json" }, body: JSON.stringify(init.body ?? {}) });
  const data = (await res.json().catch(() => null)) as (T & { error?: { message?: string } }) | null;
  if (!res.ok || !data) throw new Error(data?.error?.message ?? "The app could not reach its server. Please try again.");
  return data;
}

const fail = (error: unknown) => set({ error: error instanceof Error ? error.message : "Something went wrong." });

/** Runs one refresh at a time; events that arrive meanwhile cause exactly one more. */
function refresher(load: () => Promise<void>): () => void {
  let running = false;
  let again = false;
  const run = async () => {
    if (running) return void (again = true);
    running = true;
    try {
      await load();
    } catch (error) {
      fail(error);
    } finally {
      running = false;
      if (again) {
        again = false;
        void run();
      }
    }
  };
  return () => void run();
}

const refreshPools = refresher(async () => {
  const { pools } = await api<{ pools: PoolView[] }>("/api/pools");
  const paid = new Set(pools.flatMap((p) => p.members.filter((m) => m.paymentStatus === "PAID_LOCKED").map((m) => `${p.id}:${m.studentId}`)));
  const joined = get().invited.filter((key) => paid.has(key));
  set((s) => ({ pools, invited: s.invited.filter((key) => !paid.has(key)), justJoined: [...s.justJoined, ...joined] }));
  if (joined.length) setTimeout(() => set((s) => ({ justJoined: s.justJoined.filter((key) => !joined.includes(key)) })), JOINED_MS);
});
const refreshCampus = refresher(async () => set({ campus: await api<CampusView>("/api/campus/context") }));
const refreshStatus = refresher(async () => set({ status: await api<StatusView>("/api/auth/status") }));

function onAuthRequired(reason: AuthReason): void {
  // Never having logged in is normal (recordings are used); a login that ended needs a banner.
  if (reason !== "NOT_CONNECTED") set({ loginEnded: true });
  refreshStatus();
}

function onEvent(event: CampusEvent): void {
  switch (event.type) {
    case "mcp.call":
      set((s) => ({ calls: [event, ...s.calls].slice(0, MAX_CALLS) }));
      // The LIVE/REPLAYED label must follow both a lost connection and its return.
      if (event.status === "ERROR" || (event.status === "OK") !== (get().status?.mode === "LIVE")) refreshStatus();
      break;
    case "pool.updated":
      refreshPools();
      break;
    case "scenario.changed":
      refreshCampus();
      break;
    case "auth.required":
      onAuthRequired(event.reason);
  }
}

/** The app's single event stream. Everything is re-read on (re)connect, so missed events do not matter. */
export function connectEvents(): () => void {
  const source = new EventSource("/api/events");
  source.onopen = () => {
    set({ streamOpen: true });
    refreshCampus();
    refreshPools();
    refreshStatus();
    const { queuedQuestion } = get();
    if (queuedQuestion) {
      set({ queuedQuestion: null });
      void actions.ask(queuedQuestion);
    }
  };
  source.onerror = () => set({ streamOpen: false });
  for (const type of ["mcp.call", "pool.updated", "scenario.changed", "auth.required"] satisfies CampusEvent["type"][]) {
    source.addEventListener(type, (message) => onEvent(JSON.parse((message as MessageEvent<string>).data) as CampusEvent));
  }
  return () => source.close();
}

async function exclusively(busy: NonNullable<State["busy"]>, work: () => Promise<void>): Promise<void> {
  if (get().busy) return;
  set({ busy, error: null });
  try {
    await work();
  } catch (error) {
    fail(error);
  } finally {
    set({ busy: null });
  }
}

/** File name, mess menu, each date, then the confirmation. */
export const ingestLines = (result: IngestResult) => 3 + result.dates.length;

const addLines = (lines: readonly CartLine[], extra: readonly CartLine[]): CartLine[] => {
  const next = lines.map((l) => ({ ...l }));
  for (const line of extra) {
    const same = next.find((l) => l.skuId === line.skuId);
    if (same) same.qty = Math.min(10, same.qty + line.qty);
    else next.push({ ...line });
  }
  return next;
};

/** Whether a pick belongs with the dishes already chosen: same restaurant, same pool. */
export const sameCart = (draft: Draft | null, vertical: Draft["vertical"], pick: ConciergePick) =>
  draft !== null && draft.vertical === vertical && draft.merchantId === pick.merchantId && draft.poolId === pick.openPoolId;

export const iPaid = (pool: PoolView, studentId: string | undefined) => pool.members.some((m) => m.studentId === studentId && m.paymentStatus === "PAID_LOCKED");

/** The pool shown in the right-hand pane. Undefined while starting a brand-new one. */
export function selectPool(s: State): PoolView | undefined {
  const me = s.campus?.student;
  const mine = s.pools.filter((p) => p.hostelId === me?.hostelId);
  const chosen = mine.find((p) => p.id === s.activePoolId);
  if (chosen || (s.draft && !s.draft.poolId)) return chosen;
  return mine.find((p) => iPaid(p, me?.id) && p.status !== "AT_LOCKER") ?? mine.find((p) => p.status === "OPEN") ?? mine[0];
}

async function checkSlots(venueId: string): Promise<void> {
  const plan = get().dineoutPlan;
  if (!plan || plan.venues.find((v) => v.venueId === venueId)?.slots) return;
  const { partySize, timeSlot, perHeadBudgetPaise } = plan;
  const { venues: [checked] } = await api<DineoutPlan>("/api/dineout/plan", { method: "POST", body: { partySize, timeSlot, perHeadBudgetPaise, venueId } });
  set({ dineoutPlan: { ...plan, venues: plan.venues.map((v) => (checked && v.venueId === venueId ? checked : v)) } });
}

export const actions = {
  dismissError: () => set({ error: null }),
  setCamera: (camera: CameraPreset) => set({ camera }),
  setMode: (mode: State["mode"]) => set({ mode, near: null, activeVenueId: null, error: null }),
  rideOut: (gate: GateId) => set((s) => ({ mode: "CITY", gate, rides: s.rides + 1, near: null, activeVenueId: null, error: null })),
  arriveInCity: (venueId: string | null) => {
    set({ near: venueId });
    if (CITY_VENUES.some((v) => v.venueId === venueId)) void actions.showVenue(venueId);
  },
  /** Called by the bike. Restaurants are looked up through Swiggy MCP the first time they are reached. */
  arriveAt: (spotId: string | null) => {
    set({ near: spotId });
    const kind = SPOTS.find((s) => s.id === spotId)?.kind;
    if (kind === "FOOD" || kind === "DINEOUT") void actions.showVenue(spotId);
  },
  /** From the home screen. Always lands in TOUR, the stable default. */
  enter: async ({ scenario, question = null }: { scenario?: Scenario; question?: string | null }) => {
    set({ mode: "TOUR", near: null, queuedQuestion: question });
    if (scenario) await actions.setScenario(scenario);
  },

  ask: (message: string) =>
    exclusively("chat", async () => {
      set((s) => ({ chat: [...s.chat, { id: crypto.randomUUID(), role: "user", text: message }] }));
      const reply = await api<ConciergeReply>("/api/concierge/chat", { method: "POST", body: { message } });
      set((s) => ({ chat: [...s.chat, { id: crypto.randomUUID(), role: "assistant", reply }] }));
    }),

  setScenario: (preset: Scenario) => exclusively("scenario", async () => void (await api("/api/campus/context", { method: "PATCH", body: { preset } }))),

  uploadTimetable: () =>
    exclusively("timetable", async () => {
      set({ ingest: null });
      const result = await api<IngestResult>("/api/campus/timetable", { method: "POST" });
      for (let shown = 1; shown <= ingestLines(result); shown++) {
        set({ ingest: { result, shown } });
        await new Promise((done) => setTimeout(done, PARSE_STEP_MS));
      }
      set({ campus: await api<CampusView>("/api/campus/context") });
    }),

  /** The first pick starts a draft; more picks from the same restaurant are added to it. */
  choose: (vertical: Draft["vertical"], pick: ConciergePick) => {
    const { draft } = get();
    const line = { skuId: pick.skuId, name: pick.name, pricePaise: pick.pricePaise, qty: 1 };
    const next: Draft = draft && sameCart(draft, vertical, pick)
      ? { ...draft, lines: draft.lines.some((l) => l.skuId === line.skuId) ? draft.lines : [...draft.lines, line] }
      : { vertical, merchantId: pick.merchantId, merchantName: pick.merchantName, lines: [line], poolId: pick.openPoolId };
    set({ draft: next, activePoolId: next.poolId, camera: "jamuna", activeVenueId: null, error: null });
  },
  clearDraft: () => set({ draft: null }),
  setQuantity: (skuId: string, qty: number) =>
    set(({ draft }) => {
      const lines = draft?.lines.map((l) => (l.skuId === skuId ? { ...l, qty } : l)).filter((l) => l.qty > 0) ?? [];
      return { draft: draft && lines.length ? { ...draft, lines } : null };
    }),

  openPicker: (picker: NonNullable<State["picker"]>) => set({ picker, error: null }),
  closePicker: () => set({ picker: null, error: null }),
  loadMenu: async (merchantId: string, mateId?: string) => {
    try {
      return (await api<{ dishes: (Omit<CartLine, "qty"> & { isVeg: boolean })[] }>(`/api/menu?${new URLSearchParams({ merchantId, ...(mateId && { mateId }) })}`)).dishes;
    } catch (error) {
      fail(error);
      return [];
    }
  },
  /** Into the draft before paying; straight into the pool, with its own hold, after. */
  addDishes: (lines: CartLine[]) =>
    exclusively("dishes", async () => {
      const { draft, picker } = get();
      if (!picker) return;
      if (picker.poolId) {
        await api(`/api/pools/${picker.poolId}/items`, { method: "POST", body: { items: lines.map(({ skuId, qty }) => ({ skuId, qty })), mateId: picker.mateId } });
      } else if (draft) set({ draft: { ...draft, lines: addLines(draft.lines, lines) } });
      set({ picker: null });
    }),

  pay: () =>
    exclusively("pay", async () => {
      const { draft, campus } = get();
      if (!draft || !campus) return;
      const { student, context } = campus;
      let { poolId } = draft;
      if (!poolId) {
        const hostel = context.hostels.find((h) => h.id === student.hostelId)!;
        const { pool } = await api<{ pool: PoolView }>("/api/pools", {
          method: "POST",
          body: {
            vertical: draft.vertical, hostelId: hostel.id, floor: student.floor, dropPointId: hostel.drop_point_id,
            merchantId: draft.merchantId, merchantName: draft.merchantName, windowLabel: `${hostel.name} Floor ${student.floor} pool`,
          },
        });
        poolId = pool.id;
        set({ activePoolId: poolId, draft: { ...draft, poolId } }); // A retry must not open a second pool.
      }
      await api(`/api/pools/${poolId}/pay-lock`, { method: "POST", body: { items: draft.lines.map(({ skuId, qty }) => ({ skuId, qty })) } });
      set({ draft: null, activePoolId: poolId });
    }),

  invite: async (poolId: string, mateId: string, mateName: string) => {
    const key = `${poolId}:${mateId}`;
    if (get().invited.includes(key)) return;
    const forget = () => set((s) => ({ invited: s.invited.filter((k) => k !== key) }));
    set((s) => ({ invited: [...s.invited, key], error: null }));
    try {
      await api(`/api/pools/${poolId}/invite`, { method: "POST", body: { targetMateId: mateId } });
      setTimeout(() => {
        if (!get().invited.includes(key)) return; // Already joined.
        forget();
        set({ error: `${mateName} did not join. The pool may have closed, filled up or reached its ₹1000 limit.` });
      }, INVITE_TIMEOUT_MS);
    } catch (error) {
      forget();
      fail(error);
    }
  },

  /** Only ever called from the Confirm button. */
  dispatch: (poolId: string) =>
    exclusively("dispatch", async () => {
      const { dispatchToken } = await api<{ dispatchToken: string }>(`/api/pools/${poolId}/dispatch-token`, { method: "POST" });
      await api(`/api/pools/${poolId}/dispatch`, { method: "POST", body: { dispatchToken } });
      set({ activePoolId: poolId, camera: "locker" });
    }),

  arrive: (poolId: string) => exclusively("arrive", async () => void (await api(`/api/pools/${poolId}/simulate-arrival`, { method: "POST" }))),

  openDineout: (venueId: string | null = null) => set({ dineoutOpen: true, dineoutWanted: venueId, error: null }),
  closeDineout: () => set({ dineoutOpen: false, error: null }),
  planDineout: (wanted: { timeSlot: string; perHeadBudgetPaise: number }) =>
    exclusively("dineout", async () => {
      const plan = await api<DineoutPlan>("/api/dineout/plan", { method: "POST", body: { partySize: 6, ...wanted } });
      const wantedId = get().dineoutWanted;
      const venueId = plan.venues.find((v) => v.venueId === wantedId)?.venueId ?? plan.venues[0]!.venueId;
      set({ dineoutPlan: plan, dineoutVenueId: venueId });
      await checkSlots(venueId);
    }),
  /** Shows a restaurant at once, then checks its slots if that has not been done yet. */
  pickDineoutVenue: (venueId: string) =>
    exclusively("dineout", async () => {
      set({ dineoutVenueId: venueId });
      await checkSlots(venueId);
    }),

  showVenue: async (venueId: string | null) => {
    set({ activeVenueId: venueId });
    if (!venueId || get().venues[venueId]) return;
    const put = (value: MapVenue | "loading" | undefined) => set((s) => ({ venues: { ...s.venues, [venueId]: value } }));
    put("loading");
    try {
      put(await api<MapVenue>(`/api/map/venues/${venueId}`));
    } catch (error) {
      put(undefined); // Allows another try.
      fail(error);
    }
  },
};
