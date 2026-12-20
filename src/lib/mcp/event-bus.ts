import type { Scenario } from "../db/schema";
import { singleton } from "../runtime/singletons";
import type { McpServer } from "./servers";

export type AuthReason = "NOT_CONNECTED" | "LOGIN_EXPIRED" | "SESSION_REVOKED";

export type CampusEvent =
  | {
      type: "mcp.call"; id: string; timestamp: string; server: McpServer; tool: string; latencyMs: number;
      status: "OK" | "ERROR" | "REPLAYED"; args: unknown; response: unknown;
    }
  | { type: "pool.updated"; poolId: string }
  | { type: "scenario.changed"; scenario: Scenario }
  | { type: "auth.required"; reason: AuthReason };

export class EventBus {
  private readonly listeners = new Set<(event: CampusEvent) => void>();

  subscribe(listener: (event: CampusEvent) => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  emit(event: CampusEvent): void {
    for (const listener of [...this.listeners]) {
      try {
        listener(event);
      } catch (error) {
        console.error("Event listener failed", error); // One bad subscriber must not break a tool call.
      }
    }
  }
}

export const getEventBus = (): EventBus => singleton("eventBus", () => new EventBus());
