/** The home screen's cuisine row. Each one has recordings behind it, so it also works offline. */
export const CRAVINGS = [
  { id: "biryani", label: "Biryani", prompt: "Biryani under ₹300" },
  { id: "shawarma", label: "Shawarma", prompt: "Shawarma under ₹200" },
  { id: "dosa", label: "Dosa", prompt: "Dosa under ₹200" },
  { id: "coffee", label: "Cold coffee", prompt: "Cold coffee under ₹150" },
  { id: "energy", label: "Energy drinks", prompt: "Energy drink under ₹150" },
  { id: "maggi", label: "Maggi", prompt: "Maggi under ₹150" },
  { id: "chips", label: "Chips", prompt: "Chips under ₹100" },
] as const;
export type CravingId = (typeof CRAVINGS)[number]["id"];

/** Best pre-booking discount among the recorded Dineout venues. A test keeps it true. */
export const DINEOUT_UPTO_PERCENT = 25;
