import { rideVenues } from "../../../../lib/ride/world-layout";

export const GET = () => Response.json(rideVenues());
