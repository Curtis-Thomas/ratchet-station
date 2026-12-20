import { createHash } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { CLIENT_JS, STYLE_CSS } from "./assets.js";
import { hashPassword, RateLimiter, Sessions, safeEqual, verifyPassword } from "./auth.js";
import { CargoManifest, cargoRows } from "./cargo.js";
import { CommsArchive } from "./comms.js";
import type { StationConfig } from "./config.js";
import { type CrewMember, openStation, toCrewMember } from "./db.js";
import {
  bridgeAccessPage,
  bridgePage,
  cargoPage,
  commsPage,
  crewPage,
  homePage,
  layout,
  loginPage,
  messagePage,
  recordPage,
  registerPage,
} from "./pages.js";

type Bindings = { incoming?: IncomingMessage };
type AppEnv = { Bindings: Bindings };
type Ctx = Context<AppEnv>;

const SESSION_COOKIE = "rs_session";
const CALLSIGN = /^[a-z0-9_-]{3,24}$/;
const COMMANDER_ID = 1;

export interface StationApp {
  app: Hono<AppEnv>;
  close: () => Promise<void>;
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function createApp(config: StationConfig): StationApp {
  const station = openStation(config);
  const manifest = new CargoManifest(cargoRows(config));
  const comms = new CommsArchive(config);
  const sessions = new Sessions();
  const pinLimiter = new RateLimiter(5, 60_000);
  const loginLimiter = new RateLimiter(20, 60_000);
  const registerLimiter = new RateLimiter(10, 10 * 60_000);
  const cargoLimiter = new RateLimiter(60, 10_000);
  const cargoInFlight = new Set<string>();
  const flagHashes = {
    a01: sha256(config.flags.a01),
    a04: sha256(config.flags.a04),
    a05: sha256(config.flags.a05),
    a07: sha256(config.flags.a07),
  };

  const app = new Hono<AppEnv>();

  app.use("*", async (c, next) => {
    await next();
    c.header(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Referrer-Policy", "no-referrer");
  });
  app.use("/api/*", async (c, next) => {
    if (c.req.method === "POST" && !c.req.header("content-type")?.startsWith("application/json")) {
      return c.json({ error: "Send JSON (Content-Type: application/json)." }, 415);
    }
    return next();
  });
  app.use(
    "/api/*",
    bodyLimit({ maxSize: 16 * 1024, onError: (c) => c.json({ error: "Payload too large" }, 413) }),
  );

  function socketAddress(c: Ctx): string {
    const env = c.env as Bindings | undefined;
    return env?.incoming?.socket.remoteAddress ?? "unknown";
  }

  /** The client address as reported by our own reverse proxy (rightmost X-Forwarded-For entry). */
  function clientAddress(c: Ctx): string {
    if (config.trustProxy) {
      const last = c.req.header("x-forwarded-for")?.split(",").at(-1)?.trim();
      if (last) return last;
    }
    return socketAddress(c);
  }

  /** Rate-limit key: the client address, with IPv6 grouped by /64. */
  function clientKey(c: Ctx): string {
    const address = clientAddress(c).slice(0, 64);
    if (!address.includes(":") || address.startsWith("::ffff:")) return address;
    return address.split(":").slice(0, 4).join(":");
  }

  function bridgeClientKey(c: Ctx): string {
    const forwarded = c.req.header("x-forwarded-for");
    return forwarded?.split(",")[0]?.trim() || socketAddress(c);
  }

  function findCrew(id: number): CrewMember | undefined {
    const row = station.crew
      .prepare("SELECT id, callsign, name, role, private_log, joined_at FROM crew WHERE id = ?")
      .get(id);
    return row ? toCrewMember(row) : undefined;
  }

  function currentUser(c: Ctx): CrewMember | undefined {
    const id = sessions.get(getCookie(c, SESSION_COOKIE));
    return id === undefined ? undefined : findCrew(id);
  }

  function startSession(c: Ctx, crewId: number): void {
    setCookie(c, SESSION_COOKIE, sessions.create(crewId), {
      httpOnly: true,
      sameSite: "Lax",
      secure: config.secureCookies,
      path: "/",
      maxAge: 8 * 60 * 60,
    });
  }

  async function readBody(c: Ctx): Promise<Record<string, unknown>> {
    try {
      const body: unknown = await c.req.json();
      return body !== null && typeof body === "object" ? (body as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }

  function render(c: Ctx, title: string, body: string, status: 200 | 403 | 404 = 200) {
    return c.html(layout(title, body, currentUser(c), config.version), status);
  }

  // Static assets
  app.get("/static/station.css", (c) => c.body(STYLE_CSS, 200, { "Content-Type": "text/css" }));
  app.get("/static/station.js", (c) =>
    c.body(CLIENT_JS, 200, { "Content-Type": "text/javascript" }),
  );

  // Meta
  app.get("/healthz", (c) => c.text("ok"));
  app.get("/api/version", (c) => c.json({ version: config.version, flagSha256: flagHashes }));

  // Pages
  app.get("/", (c) => render(c, "Home", homePage()));
  app.get("/login", (c) => render(c, "Sign in", loginPage()));
  app.get("/register", (c) => render(c, "Join", registerPage()));
  app.get("/bridge-access", (c) => render(c, "Bridge access", bridgeAccessPage()));
  app.get("/cargo", (c) => render(c, "Cargo", cargoPage()));
  app.get("/comms", (c) => render(c, "Comms", commsPage()));
  app.get("/crew", (c) => (currentUser(c) ? render(c, "Crew", crewPage()) : c.redirect("/login")));
  app.get("/me", (c) => {
    const user = currentUser(c);
    return user ? c.redirect(`/crew/${user.id}`) : c.redirect("/login");
  });
  app.get("/crew/:id", (c) =>
    currentUser(c) ? render(c, "Crew record", recordPage(c.req.param("id"))) : c.redirect("/login"),
  );
  app.get("/bridge", (c) => {
    const user = currentUser(c);
    if (!user) return c.redirect("/bridge-access");
    if (user.role !== "commander") {
      return render(
        c,
        "Bridge",
        messagePage("Bridge", "Bridge access is restricted to the commander."),
        403,
      );
    }
    return render(c, "Bridge", bridgePage(config.flags.a07));
  });

  // Accounts
  app.post("/api/register", async (c) => {
    if (!registerLimiter.hit(clientKey(c))) {
      return c.json({ error: "Too many registrations. Try again later." }, 429);
    }
    const body = await readBody(c);
    const callsign = typeof body.callsign === "string" ? body.callsign.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!CALLSIGN.test(callsign)) {
      return c.json({ error: "Callsign must be 3–24 characters: a–z, 0–9, _ or -." }, 400);
    }
    if (password.length < 8 || password.length > 128) {
      return c.json({ error: "Password must be 8–128 characters." }, 400);
    }
    const count = Number(station.crew.prepare("SELECT COUNT(*) AS n FROM crew").get()?.n ?? 0);
    if (count >= config.maxCrew) {
      // Recycle the oldest visitor account rather than locking new players out.
      station.crew
        .prepare(
          "DELETE FROM crew WHERE id = (SELECT id FROM crew WHERE role = 'visitor' ORDER BY id LIMIT 1)",
        )
        .run();
    }
    try {
      const result = station.crew
        .prepare(
          "INSERT INTO crew (callsign, name, role, password_hash) VALUES (?, ?, 'visitor', ?)",
        )
        .run(callsign, callsign, hashPassword(password));
      startSession(c, Number(result.lastInsertRowid));
      return c.json({ ok: true }, 201);
    } catch {
      return c.json({ error: "That callsign is taken." }, 409);
    }
  });

  app.post("/api/login", async (c) => {
    if (!loginLimiter.hit(clientKey(c))) {
      return c.json({ error: "Too many sign-in attempts. Try again later." }, 429);
    }
    const body = await readBody(c);
    const callsign = typeof body.callsign === "string" ? body.callsign.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const row = station.crew
      .prepare("SELECT id, password_hash FROM crew WHERE callsign = ?")
      .get(callsign);
    const hash = typeof row?.password_hash === "string" ? row.password_hash : null;
    if (!row || !verifyPassword(password, hash)) {
      return c.json({ error: "Unknown callsign or wrong password." }, 401);
    }
    startSession(c, Number(row.id));
    return c.json({ ok: true });
  });

  app.post("/api/auth/pin", async (c) => {
    if (!pinLimiter.hit(bridgeClientKey(c))) {
      return c.json({ error: "Too many attempts. Bridge console locked for 60 seconds." }, 429);
    }
    const body = await readBody(c);
    const pin = typeof body.pin === "string" ? body.pin : "";
    if (!safeEqual(pin, config.commanderPin)) {
      return c.json({ error: "Incorrect PIN." }, 401);
    }
    startSession(c, COMMANDER_ID);
    return c.json({ ok: true });
  });

  app.post("/api/logout", (c) => {
    sessions.destroy(getCookie(c, SESSION_COOKIE));
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
    return c.json({ ok: true });
  });

  app.get("/api/me", (c) => {
    const user = currentUser(c);
    return user ? c.json(user) : c.json({ error: "Not signed in." }, 401);
  });

  // Crew
  app.get("/api/crew", (c) => {
    if (!currentUser(c)) return c.json({ error: "Sign in to view the roster." }, 401);
    const rows = station.crew
      .prepare("SELECT id, callsign, name, role FROM crew ORDER BY id LIMIT 200")
      .all();
    return c.json({ crew: rows });
  });

  app.get("/api/crew/:id", (c) => {
    if (!currentUser(c)) return c.json({ error: "Sign in to view crew records." }, 401);
    const id = Number(c.req.param("id"));
    if (!Number.isSafeInteger(id)) return c.json({ error: "Invalid crew id." }, 400);
    const member = findCrew(id);
    return member ? c.json(member) : c.json({ error: "No such crew member." }, 404);
  });

  // Cargo
  app.get("/api/cargo", async (c) => {
    const q = c.req.query("q") ?? "";
    if (q.length > 200) return c.json({ error: "Search is limited to 200 characters." }, 400);
    const sql = `SELECT code, description, origin, destination, mass_kg FROM cargo WHERE classified = 0 AND (code LIKE '%${q}%' OR description LIKE '%${q}%') ORDER BY code LIMIT 50`;
    const key = clientKey(c);
    if (cargoInFlight.has(key) || !cargoLimiter.hit(key)) {
      return c.json({ error: "One manifest search at a time, please." }, 429);
    }
    cargoInFlight.add(key);
    let result: Awaited<ReturnType<typeof manifest.query>>;
    try {
      result = await manifest.query(sql);
    } finally {
      cargoInFlight.delete(key);
    }
    if ("error" in result) {
      return c.json({ error: "Manifest query failed", detail: result.error }, 500);
    }
    return c.json({ results: result.rows });
  });

  // Comms
  app.get("/api/comms", (c) => c.json({ bursts: comms.bursts() }));

  app.post("/api/comms/relay", async (c) => {
    const body = await readBody(c);
    const burst = typeof body.burst === "string" ? body.burst : "";
    const result = comms.relay(burst);
    if (result === "accepted") return c.json({ ok: true });
    if (result === "bad-padding") {
      return c.json({ error: "Relay rejected burst: bad padding." }, 400);
    }
    return c.json({ error: "Relay rejected burst: malformed burst." }, 400);
  });

  app.notFound((c) => {
    if (c.req.path.startsWith("/api/")) return c.json({ error: "Not found." }, 404);
    return render(c, "Not found", messagePage("Not found", "No such deck."), 404);
  });

  app.onError((error, c) => {
    console.error(error);
    return c.json({ error: "Internal error." }, 500);
  });

  return {
    app,
    close: async () => {
      manifest.close();
      station.crew.close();
    },
  };
}
