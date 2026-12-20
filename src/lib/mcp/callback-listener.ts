import { createServer, type Server } from "node:http";
import { APP_ORIGIN } from "../http";
import { singleton } from "../runtime/singletons";
import { isMcpServer } from "./servers";

const OPEN_FOR_MS = 10 * 60_000;

/**
 * Swiggy only permits http://localhost/callback (port 80), while the app runs on
 * port 3000. This loopback-only listener forwards the login back to the app,
 * which checks the signed cookie and state. It closes itself after 10 minutes.
 */
class CallbackListener {
  private servers: Server[] = [];
  private opening?: Promise<void>;
  private timer?: NodeJS.Timeout;

  async open(): Promise<void> {
    if (!this.servers.length) {
      this.opening ??= this.listen().finally(() => (this.opening = undefined));
      await this.opening;
    }
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.close(), OPEN_FOR_MS);
    this.timer.unref();
  }

  close(): void {
    clearTimeout(this.timer);
    for (const server of this.servers) server.close();
    this.servers = [];
  }

  private async listen(): Promise<void> {
    const opened: Server[] = [];
    for (const host of ["127.0.0.1", "::1"]) {
      const server = createServer((req, res) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        const target = url.searchParams.get("state")?.split(".")[0];
        if (url.pathname !== "/callback" || !isMcpServer(target)) {
          res.writeHead(404, { connection: "close" }).end("Not found");
          return;
        }
        res.writeHead(302, { location: `${APP_ORIGIN}/api/auth/callback/${target}${url.search}`, "cache-control": "no-store", connection: "close" }).end();
      });
      try {
        await new Promise<void>((ok, fail) => {
          server.once("error", fail);
          server.listen({ port: 80, host, exclusive: true }, ok);
        });
        opened.push(server);
      } catch (error) {
        // Some machines have IPv6 turned off; anything else means login cannot work.
        if ((error as NodeJS.ErrnoException).code === "EADDRNOTAVAIL") continue;
        for (const s of opened) s.close();
        throw error;
      }
    }
    if (!opened.length) throw new Error("No loopback address is available.");
    this.servers = opened;
  }
}

export const getCallbackListener = (): CallbackListener => singleton("callbackListener", () => new CallbackListener());
