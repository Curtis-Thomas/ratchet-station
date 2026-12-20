import { randomInt } from "node:crypto";

export interface StationConfig {
  version: string;
  port: number;
  host: string;
  production: boolean;
  /** Behind a reverse proxy that appends the client address to X-Forwarded-For. */
  trustProxy: boolean;
  secureCookies: boolean;
  flags: { a01: string; a04: string; a05: string; a07: string };
  commanderPin: string;
  maxCrew: number;
  /** Restart the process after this many minutes so the station resets. 0 disables. */
  resetMinutes: number;
}

export const STATION_VERSION = "v1";

const FLAG_PATTERN = /^RATCHET\{[A-Za-z0-9_-]{22,}\}$/;
const PIN_PATTERN = /^\d{4}$/;

type Env = Record<string, string | undefined>;

export function loadConfig(env: Env = process.env): StationConfig {
  const production = env.NODE_ENV === "production";
  const flags = {
    a01: env.FLAG_A01 ?? "RATCHET{dummy-a01-local-practice-flag}",
    a04: env.FLAG_A04 ?? "RATCHET{dummy-a04-local-practice-flag}",
    a05: env.FLAG_A05 ?? "RATCHET{dummy-a05-local-practice-flag}",
    a07: env.FLAG_A07 ?? "RATCHET{dummy-a07-local-practice-flag}",
  };
  const commanderPin = env.COMMANDER_PIN ?? String(randomInt(0, 10_000)).padStart(4, "0");

  if (production) {
    for (const [name, value] of Object.entries(flags)) {
      if (!FLAG_PATTERN.test(value) || value.includes("dummy")) {
        throw new Error(`Refusing to start: FLAG_${name.toUpperCase()} is missing or malformed.`);
      }
    }
    if (env.COMMANDER_PIN === undefined) {
      throw new Error("Refusing to start: COMMANDER_PIN is not set.");
    }
  }
  if (!PIN_PATTERN.test(commanderPin)) {
    throw new Error("COMMANDER_PIN must be exactly four digits.");
  }

  return {
    version: STATION_VERSION,
    port: Number(env.PORT ?? 8080),
    host: env.HOST ?? "0.0.0.0",
    production,
    trustProxy: env.TRUST_PROXY === "1",
    secureCookies: env.SECURE_COOKIES === "1",
    flags,
    commanderPin,
    maxCrew: Number(env.MAX_CREW ?? 5000),
    resetMinutes: Number(env.RESET_MINUTES ?? 0),
  };
}
