export async function register(): Promise<void> {
  // Next also compiles this file for the edge runtime. Only a positive check lets it leave the database code out there.
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { start } = await import("./lib/runtime/startup");
    start();
  }
}
