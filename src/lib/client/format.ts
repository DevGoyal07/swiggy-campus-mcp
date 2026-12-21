/** ₹5, ₹9.74 */
export const rupees = (paise: number): string => `₹${paise % 100 ? (paise / 100).toFixed(2) : paise / 100}`;

export const timeIst = (iso: string): string =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

/** "20:00" becomes "8:00 pm". */
export const slotLabel = (time: string): string => timeIst(`2026-01-01T${time}:00+05:30`);
/** "2026-12-18" becomes "Fri, 18 Dec". */
export const dayLabel = (date: string): string =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" }).format(new Date(`${date}T12:00:00+05:30`));

export const clockIst = (iso: string): string =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(iso));

/** Swiggy sends logins back only to this computer, so a hosted copy never offers one. */
export const canLogIn = (): boolean => typeof window !== "undefined" && ["localhost", "127.0.0.1"].includes(window.location.hostname);
