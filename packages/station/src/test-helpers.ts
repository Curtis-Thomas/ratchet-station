import { createApp } from "./app.js";
import { loadConfig, type StationConfig } from "./config.js";

export const TEST_PIN = "4821";

export function testStation(env: Record<string, string> = {}) {
  const config: StationConfig = loadConfig({ COMMANDER_PIN: TEST_PIN, ...env });
  const station = createApp(config);
  const request = (path: string, init: RequestInit = {}) => station.app.request(path, init);
  return { config, request, close: station.close };
}

export function cookieFrom(res: Response): string {
  const header = res.headers.get("set-cookie") ?? "";
  return header.split(";")[0] ?? "";
}

// Responses in tests are dynamic JSON; a permissive return keeps tests readable.
// biome-ignore lint/suspicious/noExplicitAny: test-only JSON access
export async function readJson(res: Response): Promise<any> {
  return res.json();
}

export function json(body: unknown, extra: Record<string, string> = {}): RequestInit {
  return {
    method: "POST",
    headers: { "content-type": "application/json", ...extra },
    body: JSON.stringify(body),
  };
}
