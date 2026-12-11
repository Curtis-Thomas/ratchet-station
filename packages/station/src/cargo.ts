import { Worker } from "node:worker_threads";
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

// The manifest database lives in a worker thread. node:sqlite cannot interrupt
// a running query, so a runaway query would otherwise freeze the whole station.
// The worker is terminated and rebuilt when a query exceeds the time limit.
const WORKER_SOURCE = `
const { parentPort, workerData } = require("node:worker_threads");
const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync(":memory:", {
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
for (const row of workerData.rows) insert.run(...row);
db.exec("PRAGMA query_only = ON");
parentPort.on("message", ({ id, sql }) => {
  try {
    const rows = db.prepare(sql).all().slice(0, 200);
    parentPort.postMessage({ id, rows });
  } catch (error) {
    parentPort.postMessage({ id, error: String(error && error.message ? error.message : error) });
  }
});
`;

export type QueryResult = { rows: Record<string, unknown>[] } | { error: string };

interface Pending {
  id: number;
  sql: string;
  resolve: (result: QueryResult) => void;
}

export class CargoManifest {
  readonly #rows: CargoRow[];
  readonly #timeoutMs: number;
  readonly #maxQueue: number;
  readonly #queue: Pending[] = [];
  #worker: Worker | undefined;
  #current: { pending: Pending; timer: NodeJS.Timeout } | undefined;
  #nextId = 1;

  constructor(rows: CargoRow[], timeoutMs = 1000, maxQueue = 50) {
    this.#rows = rows;
    this.#timeoutMs = timeoutMs;
    this.#maxQueue = maxQueue;
  }

  query(sql: string): Promise<QueryResult> {
    if (this.#queue.length >= this.#maxQueue) {
      return Promise.resolve({ error: "Manifest is busy. Try again shortly." });
    }
    return new Promise((resolve) => {
      this.#queue.push({ id: this.#nextId++, sql, resolve });
      this.#pump();
    });
  }

  async close(): Promise<void> {
    const worker = this.#worker;
    this.#worker = undefined;
    if (worker) await worker.terminate();
  }

  #spawn(): Worker {
    const worker = new Worker(WORKER_SOURCE, {
      eval: true,
      workerData: { rows: this.#rows },
      resourceLimits: { maxOldGenerationSizeMb: 64 },
    });
    worker.unref();
    worker.on("message", (message: { id: number } & QueryResult) => {
      const current = this.#current;
      if (!current || current.pending.id !== message.id) return;
      clearTimeout(current.timer);
      this.#current = undefined;
      current.pending.resolve(
        "error" in message ? { error: message.error } : { rows: message.rows },
      );
      this.#pump();
    });
    worker.on("error", () => this.#restart("Manifest query failed."));
    return worker;
  }

  #pump(): void {
    if (this.#current) return;
    const pending = this.#queue.shift();
    if (!pending) return;
    this.#worker ??= this.#spawn();
    const timer = setTimeout(() => this.#restart("Manifest query timed out."), this.#timeoutMs);
    this.#current = { pending, timer };
    this.#worker.postMessage({ id: pending.id, sql: pending.sql });
  }

  #restart(reason: string): void {
    const current = this.#current;
    this.#current = undefined;
    if (current) {
      clearTimeout(current.timer);
      current.pending.resolve({ error: reason });
    }
    const worker = this.#worker;
    this.#worker = undefined;
    void worker?.terminate();
    this.#pump();
  }
}
