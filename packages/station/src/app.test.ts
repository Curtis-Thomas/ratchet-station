import { createHash } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";
import { cookieFrom, json, readJson, TEST_PIN, testStation } from "./test-helpers.js";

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

async function register(request: ReturnType<typeof station>["request"], callsign: string) {
  const res = await request("/api/register", json({ callsign, password: "correct horse" }));
  expect(res.status).toBe(201);
  return cookieFrom(res);
}

describe("config", () => {
  it("uses dummy flags outside production", () => {
    const config = loadConfig({});
    expect(config.flags.a01).toContain("dummy");
    expect(config.commanderPin).toMatch(/^\d{4}$/);
  });

  it("refuses to start in production with dummy or missing flags", () => {
    expect(() => loadConfig({ NODE_ENV: "production", COMMANDER_PIN: "1234" })).toThrow(/FLAG_A01/);
  });

  it("starts in production with well-formed flags and a PIN", () => {
    const flag = (s: string) => `RATCHET{${s.repeat(24)}}`;
    const config = loadConfig({
      NODE_ENV: "production",
      FLAG_A01: flag("a"),
      FLAG_A04: flag("d"),
      FLAG_A05: flag("b"),
      FLAG_A07: flag("c"),
      COMMANDER_PIN: "0042",
    });
    expect(config.production).toBe(true);
  });
});

describe("meta", () => {
  it("publishes the version and SHA-256 of each flag, never the flags", async () => {
    const { request, config } = station();
    const res = await request("/api/version");
    const body = await readJson(res);
    expect(body.version).toBe("v1");
    expect(body.flagSha256.a05).toBe(createHash("sha256").update(config.flags.a05).digest("hex"));
    expect(body.flagSha256.a04).toBe(createHash("sha256").update(config.flags.a04).digest("hex"));
    expect(JSON.stringify(body)).not.toContain("RATCHET{");
  });

  it("sends security headers", async () => {
    const { request } = station();
    const res = await request("/");
    expect(res.headers.get("content-security-policy")).toContain("script-src 'self'");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });
});

describe("accounts", () => {
  it("registers a visitor and signs them in", async () => {
    const { request } = station();
    const cookie = await register(request, "zara");
    const me = await readJson(await request("/api/me", { headers: { cookie } }));
    expect(me).toMatchObject({ callsign: "zara", role: "visitor" });
  });

  it("rejects bad callsigns, short passwords and duplicates", async () => {
    const { request } = station();
    expect(
      (await request("/api/register", json({ callsign: "<b>x</b>", password: "longenough" })))
        .status,
    ).toBe(400);
    expect(
      (await request("/api/register", json({ callsign: "okname", password: "short" }))).status,
    ).toBe(400);
    await register(request, "okname");
    expect(
      (await request("/api/register", json({ callsign: "okname", password: "longenough" }))).status,
    ).toBe(409);
  });

  it("signs in with a password and out again", async () => {
    const { request } = station();
    await register(request, "milo");
    const bad = await request("/api/login", json({ callsign: "milo", password: "wrong pass" }));
    expect(bad.status).toBe(401);
    const res = await request("/api/login", json({ callsign: "milo", password: "correct horse" }));
    const cookie = cookieFrom(res);
    expect((await request("/api/me", { headers: { cookie } })).status).toBe(200);
    await request("/api/logout", json({}, { cookie }));
    expect((await request("/api/me", { headers: { cookie } })).status).toBe(401);
  });

  it("cannot sign in as the commander with a password", async () => {
    const { request } = station();
    const res = await request("/api/login", json({ callsign: "commander", password: "" }));
    expect(res.status).toBe(401);
  });
});

describe("bridge", () => {
  it("unlocks with the correct PIN and shows the bridge", async () => {
    const { request, config } = station();
    const res = await request("/api/auth/pin", json({ pin: TEST_PIN }));
    expect(res.status).toBe(200);
    const bridge = await request("/bridge", { headers: { cookie: cookieFrom(res) } });
    expect(await bridge.text()).toContain(config.flags.a07);
  });

  it("rejects a wrong PIN and locks after five attempts", async () => {
    const { request } = station();
    for (let i = 0; i < 5; i++) {
      expect((await request("/api/auth/pin", json({ pin: "0000" }))).status).toBe(401);
    }
    expect((await request("/api/auth/pin", json({ pin: TEST_PIN }))).status).toBe(429);
  });

  it("is closed to visitors", async () => {
    const { request, config } = station();
    const cookie = await register(request, "tourist");
    const res = await request("/bridge", { headers: { cookie } });
    expect(res.status).toBe(403);
    expect(await res.text()).not.toContain(config.flags.a07);
  });
});

describe("crew", () => {
  it("requires sign-in for the roster and records", async () => {
    const { request } = station();
    expect((await request("/api/crew")).status).toBe(401);
    expect((await request("/api/crew/1")).status).toBe(401);
  });

  it("lists the roster without private logs", async () => {
    const { request } = station();
    const cookie = await register(request, "newbie");
    const body = await readJson(await request("/api/crew", { headers: { cookie } }));
    expect(body.crew.map((m: { callsign: string }) => m.callsign)).toContain("commander");
    expect(JSON.stringify(body)).not.toContain("private");
  });
});

describe("cargo manifest", () => {
  it("finds public cargo by code or description", async () => {
    const { request } = station();
    const body = await readJson(await request("/api/cargo?q=coffee"));
    expect(body.results).toHaveLength(1);
    expect(body.results[0].code).toBe("CD-4101");
  });

  it("does not list classified cargo in normal searches", async () => {
    const { request, config } = station();
    const body = await readJson(await request("/api/cargo?q="));
    expect(body.results.length).toBeGreaterThan(5);
    expect(JSON.stringify(body)).not.toContain(config.flags.a05);
  });

  it("limits search length", async () => {
    const { request } = station();
    expect((await request(`/api/cargo?q=${"a".repeat(201)}`)).status).toBe(400);
  });
});

describe("comms terminal", () => {
  it("lists bursts without exposing a sealed burst", async () => {
    const { request, config } = station();
    const body = await readJson(await request("/api/comms"));
    expect(body.bursts.length).toBeGreaterThan(0);
    expect(JSON.stringify(body)).not.toContain(config.flags.a04);
    for (const burst of body.bursts) {
      expect(burst.ciphertext).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
    }
  });

  it("accepts a listed burst at the relay and rejects malformed input", async () => {
    const { request } = station();
    const body = await readJson(await request("/api/comms"));
    const accepted = await request("/api/comms/relay", json({ burst: body.bursts[0].ciphertext }));
    expect(accepted.status).toBe(200);
    const malformed = await request("/api/comms/relay", json({ burst: "not a burst!!" }));
    expect(malformed.status).toBe(400);
    const missing = await request("/api/comms/relay", json({}));
    expect(missing.status).toBe(400);
  });
});

describe("pages", () => {
  it("renders the public pages", async () => {
    const { request } = station();
    for (const path of ["/", "/login", "/register", "/bridge-access", "/cargo", "/comms"]) {
      const res = await request(path);
      expect(res.status, path).toBe(200);
      expect(await res.text()).toContain("RATCHET STATION");
    }
  });

  it("escapes the record id it echoes", async () => {
    const { request } = station();
    const cookie = await register(request, "escaper");
    const html = await (
      await request('/crew/"><script>x</script>', { headers: { cookie } })
    ).text();
    expect(html).not.toContain("<script>x</script>");
  });
});
