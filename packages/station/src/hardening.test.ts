import { afterEach, describe, expect, it } from "vitest";
import { RateLimiter, Sessions } from "./auth.js";
import { CargoManifest, cargoRows } from "./cargo.js";
import { loadConfig } from "./config.js";
import { cookieFrom, json, readJson, testStation } from "./test-helpers.js";

let close: (() => Promise<void>) | undefined;
afterEach(async () => {
  await close?.();
  close = undefined;
});
function station(env: Record<string, string> = {}) {
  const s = testStation(env);
  close = s.close;
  return s;
}

describe("cross-site requests", () => {
  it("rejects POSTs that are not JSON", async () => {
    const { request } = station();
    const res = await request("/api/login", {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: JSON.stringify({ callsign: "x", password: "y" }),
    });
    expect(res.status).toBe(415);
  });
});

describe("sessions", () => {
  it("caps sessions per crew member without evicting others", () => {
    const sessions = new Sessions(60_000, 1000, 3);
    const visitor = sessions.create(7);
    const first = sessions.create(1);
    for (let i = 0; i < 10; i++) sessions.create(1);
    expect(sessions.get(visitor)).toBe(7);
    expect(sessions.get(first)).toBeUndefined();
  });
});

describe("rate limiter", () => {
  it("treats very long keys by their first 64 characters", () => {
    const limiter = new RateLimiter(1, 60_000);
    expect(limiter.hit(`${"a".repeat(64)}x`)).toBe(true);
    expect(limiter.hit(`${"a".repeat(64)}y`)).toBe(false);
  });
});

describe("capacity", () => {
  it("recycles the oldest visitor instead of refusing new players", async () => {
    const { request } = station({ MAX_CREW: "8", TRUST_PROXY: "1" });
    const reg = (callsign: string, ip: string) =>
      request(
        "/api/register",
        json({ callsign, password: "longenough" }, { "x-forwarded-for": ip }),
      );
    expect((await reg("first", "10.0.0.1")).status).toBe(201);
    expect((await reg("second", "10.0.0.2")).status).toBe(201);
    const third = await reg("third", "10.0.0.3");
    expect(third.status).toBe(201);
    const cookie = cookieFrom(third);
    const roster = await readJson(await request("/api/crew", { headers: { cookie } }));
    const callsigns = roster.crew.map((m: { callsign: string }) => m.callsign);
    expect(callsigns).not.toContain("first");
    expect(callsigns).toContain("commander");
    expect(callsigns).toContain("third");
  });
});

describe("cargo manifest process", () => {
  it("answers normal queries and stops its process on close", async () => {
    const manifest = new CargoManifest(cargoRows(loadConfig({ COMMANDER_PIN: "0000" })));
    const result = await manifest.query("SELECT code FROM cargo WHERE code = 'CA-1042'");
    expect(result).toEqual({ rows: [{ code: "CA-1042" }] });
    const pid = manifest.pid;
    expect(pid).toBeTypeOf("number");
    manifest.close();
    await new Promise((r) => setTimeout(r, 200));
    expect(() => process.kill(pid as number, 0)).toThrow();
  });

  it("kills a query that runs past the time limit and keeps serving", async () => {
    const manifest = new CargoManifest(cargoRows(loadConfig({ COMMANDER_PIN: "0000" })), 300);
    const pending = manifest.query(
      "WITH RECURSIVE r(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM r) SELECT max(n) FROM r",
    );
    const stuckPid = manifest.pid;
    expect(await pending).toEqual({ error: "Manifest query timed out." });
    await new Promise((r) => setTimeout(r, 200));
    expect(() => process.kill(stuckPid as number, 0)).toThrow();
    const ok = await manifest.query("SELECT count(*) AS n FROM cargo");
    expect(ok).toEqual({ rows: [{ n: 15 }] });
    manifest.close();
  });

  it("caps oversized results", async () => {
    const manifest = new CargoManifest(cargoRows(loadConfig({ COMMANDER_PIN: "0000" })));
    const big = await manifest.query(
      "SELECT zeroblob(900000) AS b, hex(randomblob(4000)) AS h FROM cargo",
    );
    expect(JSON.stringify(big).length).toBeLessThan(300_000);
    manifest.close();
  });
});
