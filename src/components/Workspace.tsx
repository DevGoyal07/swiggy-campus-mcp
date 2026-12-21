"use client";

import { X } from "lucide-react";
import { useEffect } from "react";
import { canLogIn } from "../lib/client/format";
import { actions, connectEvents, useCampus } from "../lib/client/store";
import { CityShell } from "./city/CityShell";
import { ConciergeChat } from "./concierge/ConciergeChat";
import { DineoutBonusModal } from "./dineout/DineoutBonusModal";
import { CampusMap } from "./map/CampusMap";
import { WingCartDrawer } from "./pool/WingCartDrawer";
import { RideShell } from "./ride/RideShell";
import { McpWireInspector } from "./telemetry/McpWireInspector";
import { TopBar } from "./TopBar";

export function Workspace() {
  useEffect(connectEvents, []);
  const error = useCampus((s) => s.error);
  const loginEnded = useCampus((s) => s.loginEnded);
  const riding = useCampus((s) => s.mode !== "TOUR");
  const inCity = useCampus((s) => s.mode === "CITY");

  return (
    <div className={`flex flex-col ${riding ? "h-dvh" : "min-h-screen xl:h-screen"}`}>
      {!riding && <TopBar />}
      {loginEnded && canLogIn() && (
        <div role="alert" className="flex items-center justify-center gap-4 bg-ink px-4 py-2.5 text-[15px] font-semibold text-white">
          Your Swiggy login has ended. Recorded results are being used until you log in again.
          <a href="/api/auth/connect/food" className="rounded-full bg-white px-4 py-1 font-bold text-ink">Log in to Swiggy</a>
        </div>
      )}
      {/* Only one 3D scene exists at a time. */}
      {inCity ? <CityShell /> : riding ? <RideShell /> : <main className="grid min-h-0 flex-1 gap-4 p-4 min-[1700px]:gap-3 min-[1700px]:p-3 xl:max-[1700px]:grid-cols-[340px_minmax(0,1fr)_380px] min-[1700px]:grid-cols-[400px_minmax(0,1fr)_430px]">
        <ConciergeChat />
        {/* On a recording-size screen the map gets most of the height; opening a call gives the inspector room to read it. */}
        <div className="grid min-h-0 min-w-0 gap-4 max-xl:order-last min-[1700px]:gap-3 xl:max-[1700px]:grid-rows-[minmax(0,1fr)_clamp(140px,24vh,252px)] min-[1700px]:grid-rows-[minmax(0,1fr)_168px] min-[1700px]:has-[[open]]:grid-rows-[minmax(0,1fr)_340px]">
          <CampusMap />
          <McpWireInspector />
        </div>
        <WingCartDrawer />
      </main>}
      <DineoutBonusModal />
      {error && (
        <div role="alert" className="fixed bottom-6 left-1/2 z-50 flex max-w-[90vw] -translate-x-1/2 items-center gap-3 rounded-2xl bg-[#b91c1c] px-5 py-3 text-[15px] font-semibold text-white shadow-lg">
          {error}
          <button type="button" aria-label="Dismiss message" onClick={actions.dismissError}><X size={18} /></button>
        </div>
      )}
    </div>
  );
}
