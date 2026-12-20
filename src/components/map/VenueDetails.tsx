import { Star } from "lucide-react";
import { dayLabel, rupees } from "../../lib/client/format";
import type { MapVenue } from "../../lib/client/types";
import { Badge } from "../Badge";

const join = (parts: (string | null | false)[]) => parts.filter(Boolean).join(" • ");

/** What Swiggy says about one restaurant. Shared by TOUR pins and RIDE approach cards. */
export function VenueDetails({ venue }: { venue: MapVenue }) {
  const badge = venue.replayed ? <Badge tone="REPLAYED" /> : <Badge tone="LIVE" />;
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[18px] font-extrabold leading-tight">{venue.name}</p>
        {venue.rating !== null && (
          <span className="inline-flex items-center gap-1 rounded-md bg-[#0c7a50] px-1.5 py-0.5 text-[14px] font-bold text-white"><Star size={13} className="fill-white" aria-hidden />{venue.rating}</span>
        )}
      </div>
      {venue.kind === "FOOD" ? (
        <>
          <p className="mt-1 text-[14px] text-ink-2">{join([venue.area, venue.costForTwo, venue.open && venue.etaMins ? `${venue.etaMins} mins` : null])}</p>
          {venue.topDish && <p className="mt-2 text-[15px]"><b>{venue.topDish.name}</b> {rupees(venue.topDish.pricePaise)}</p>}
          <p className="mt-2.5 flex items-center gap-2 text-[14px] text-ink-2">{badge}{venue.open ? "Open" : "Closed"}{venue.replayed ? " when recorded" : " now"}</p>
        </>
      ) : (
        <>
          <p className="mt-1 text-[14px] text-ink-2">{join([venue.cuisines.join(", "), venue.costForTwoPaise > 0 && `${rupees(venue.costForTwoPaise)} for two`])}</p>
          <p className="text-[14px] text-ink-3">{join([venue.area, venue.distance, venue.timings])}</p>
          {venue.offer && <p className="mt-2.5 rounded-lg bg-green px-2.5 py-1 text-[15px] font-bold text-white">{venue.offer.title}</p>}
          <p className="mt-2.5 flex items-center gap-2 text-[14px] text-ink-2">{badge}{venue.slots ? `${venue.slots.count} slots found for ${dayLabel(venue.slots.date)}` : venue.replayed ? "When recorded" : "Now"}</p>
        </>
      )}
    </>
  );
}
