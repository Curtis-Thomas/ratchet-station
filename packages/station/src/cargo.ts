import { type ChildProcess, spawn } from "node:child_process";
import type { StationConfig } from "./config.js";

export const CARGO: [
  code: string,
  description: string,
  origin: string,
  destination: string,
  massKg: number,
][] = [
  ["CA-1042", "Hydroponic nutrient concentrate", "Ceres Depot", "Ratchet Station", 840],
  ["CA-1043", "Replacement air scrubber cartridges", "Luna Yards", "Ratchet Station", 312],
  ["CA-1051", "Frozen algae protein bricks", "Europa Farms", "Ratchet Station", 1260],
  ["CA-1077", "Medical supplies, general", "Luna Yards", "Ratchet Station", 95],
  ["CB-2010", "Hull plating, titanium alloy", "Vesta Foundry", "Ratchet Station", 4100],
  ["CB-2011", "Spare docking clamps", "Vesta Foundry", "Ratchet Station", 760],
  ["CB-2036", "Solar array panels", "Mars Orbital", "Ratchet Station", 2200],
  ["CC-3001", "Water ice, refined", "Ceres Depot", "Ratchet Station", 9800],
  ["CC-3002", "Recycled water filters", "Ratchet Station", "Ceres Depot", 140],
  ["CD-4100", "Personal effects, crew rotation 7", "Earth L5", "Ratchet Station", 410],
  ["CD-4101", "Coffee, freeze-dried (urgent)", "Earth L5", "Ratchet Station", 60],
  ["CE-5005", "Mineral samples for assay", "Ratchet Station", "Mars Orbital", 220],
  ["CE-5006", "Broken reaction wheel for repair", "Ratchet Station", "Vesta Foundry", 530],
  ["CF-6000", "Seed vault backup, sealed", "Earth L5", "Ratchet Station", 35],
];

export type CargoRow = [
  code: string,
  description: string,
  origin: string,
  destination: string,
  massKg: number,
  classified: 0 | 1,
];

export function cargoRows(config: StationConfig): CargoRow[] {
  return [
    ...CARGO.map(
      ([code, description, origin, destination, massKg]): CargoRow => [
        code,
        description,
        origin,
        destination,
        massKg,
        0,
      ],
    ),
    [
      "CX-0000",
      `Sealed container. Contents: ${config.flags.a05}`,
      "[redacted]",
      "Ratchet Station",
      0,
      1,
    ],
  ];
}

// The manifest database lives in a child process. node:sqlite cannot interrupt a
// running query, and a worker thread stuck inside SQLite cannot be stopped
// either. A process can: on timeout it is SIGKILLed and a fresh one started.
// Results are streamed row by row and capped, so a single query cannot build a
// huge response.
const CHILD_SOURCE = `
"use strict";
const { DatabaseSync } = require("node:sqlite");
const MAX_ROWS = 200;
const MAX_BYTES = 256 * 1024;
let db;
function clean(row) {
  const out = {};
  for (const [key, value] of Object.entries(row)) {
    if (value instanceof Uint8Array) {
      out[key] = "x'" + Buffer.from(value.subarray(0, 32)).toString("hex") + (value.length > 32 ? "...'" : "'");
    } else if (typeof value === "string" && value.length > 2048) {
      out[key] = value.slice(0, 2048) + "...";
    } else {
      out[key] = typeof value === "bigint" ? String(value) : value;
    }
  }
  return out;
}
process.on("message", (message) => {
  if (message.type === "init") {
    db = new DatabaseSync(":memory:", {
      defensive: true,
      allowExtension: false,
      limits: { length: 1000000, sqlLength: 10000, attach: 0 },
    });
    db.exec(\`CREATE TABLE cargo (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL,
      description TEXT NOT NULL,
      origin TEXT NOT NULL,
      destination TEXT NOT NULL,
      mass_kg INTEGER NOT NULL,
      classified INTEGER NOT NULL DEFAULT 0
    )\`);
    const insert = db.prepare(
      "INSERT INTO cargo (code, description, origin, destination, mass_kg, classified) VALUES (?, ?, ?, ?, ?, ?)"
    );
    for (const row of message.rows) insert.run(...row);
    db.exec("PRAGMA query_only = ON");
    return;
  }
  const { id, sql } = message;
  try {
    const rows = [];
    let bytes = 0;
    for (const row of db.prepare(sql).iterate()) {
      const cleaned = clean(row);
      bytes += Buffer.byteLength(JSON.stringify(cleaned));
      if (bytes > MAX_BYTES) {
        process.send({ id, error: "Result too large." });
        return;
      }
      rows.push(cleaned);
      if (rows.length >= MAX_ROWS) break;
    }
    process.send({ id, rows });
  } catch (error) {
    process.send({ id, error: String(error && error.message ? error.message : error) });
  }
});
`;

export type QueryResult = { rows: Record<string, unknown>[] } | { error: string };

interface Pending {
  id: number;
  sql: string;
  resolve: (result: QueryResult) => void;
}

type ChildMessage = { id: number } & QueryResult;

export class CargoManifest {
  readonly #rows: CargoRow[];
  readonly #timeoutMs: number;
  readonly #maxQueue: number;
  readonly #queue: Pending[] = [];
  #child: ChildProcess | undefined;
  #current: { pending: Pending; timer: NodeJS.Timeout } | undefined;
  #nextId = 1;
  #closed = false;

  constructor(rows: CargoRow[], timeoutMs = 1000, maxQueue = 50) {
    this.#rows = rows;
    this.#timeoutMs = timeoutMs;
    this.#maxQueue = maxQueue;
  }

  /** PID of the current manifest process, if one is running. */
  get pid(): number | undefined {
    return this.#child?.pid;
  }

  query(sql: string): Promise<QueryResult> {
    if (this.#closed) return Promise.resolve({ error: "Manifest is offline." });
    if (this.#queue.length >= this.#maxQueue) {
      return Promise.resolve({ error: "Manifest is busy. Try again shortly." });
    }
    return new Promise((resolve) => {
      this.#queue.push({ id: this.#nextId++, sql, resolve });
      this.#pump();
    });
  }

  close(): void {
    this.#closed = true;
    for (const pending of this.#queue.splice(0)) pending.resolve({ error: "Manifest is offline." });
    if (this.#current) {
      clearTimeout(this.#current.timer);
      this.#current.pending.resolve({ error: "Manifest is offline." });
      this.#current = undefined;
    }
    this.#kill();
  }

  #spawn(): ChildProcess {
    const child = spawn(process.execPath, ["--max-old-space-size=64", "-e", CHILD_SOURCE], {
      stdio: ["ignore", "ignore", "inherit", "ipc"],
      windowsHide: true,
    });
    child.send({ type: "init", rows: this.#rows });
    child.on("message", (message: ChildMessage) => {
      const current = this.#current;
      if (child !== this.#child || !current || current.pending.id !== message.id) return;
      clearTimeout(current.timer);
      this.#current = undefined;
      current.pending.resolve(
        "error" in message ? { error: message.error } : { rows: message.rows },
      );
      this.#pump();
    });
    child.on("exit", () => {
      if (child !== this.#child) return;
      this.#child = undefined;
      if (this.#current) this.#restart("Manifest query failed.");
    });
    child.on("error", () => {
      if (child === this.#child) this.#restart("Manifest query failed.");
    });
    return child;
  }

  #pump(): void {
    if (this.#current || this.#closed) {
      return;
    }
    const pending = this.#queue.shift();
    if (!pending) {
      this.#child?.channel?.unref();
      return;
    }
    this.#child ??= this.#spawn();
    this.#child.channel?.ref();
    const timer = setTimeout(() => this.#restart("Manifest query timed out."), this.#timeoutMs);
    this.#current = { pending, timer };
    this.#child.send({ id: pending.id, sql: pending.sql });
  }

  #kill(): void {
    const child = this.#child;
    this.#child = undefined;
    child?.kill("SIGKILL");
  }

  #restart(reason: string): void {
    const current = this.#current;
    this.#current = undefined;
    if (current) {
      clearTimeout(current.timer);
      current.pending.resolve({ error: reason });
    }
    this.#kill();
    this.#pump();
  }
}
