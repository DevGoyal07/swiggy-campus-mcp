/**
 * Real orders are cash on delivery and cannot be cancelled, so both flags must be
 * set by hand: ENABLE_REAL_ORDERS=true and DEMO_RECORDING=false. Missing means off.
 */
export const realOrdersEnabled = (env: Record<string, string | undefined> = process.env): boolean =>
  env.ENABLE_REAL_ORDERS === "true" && env.DEMO_RECORDING === "false" && env.MCP_MODE !== "replay" && env.PUBLIC_DEMO !== "true";
