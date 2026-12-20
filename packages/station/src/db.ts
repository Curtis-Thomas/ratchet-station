import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { hashPassword } from "./auth.js";
import type { StationConfig } from "./config.js";

export interface CrewMember {
  id: number;
  callsign: string;
  name: string;
  role: string;
  privateLog: string;
  joinedAt: string;
}

export interface Station {
  /** Crew records and credentials. The cargo manifest lives in its own worker (cargo.ts). */
  crew: DatabaseSync;
}

interface SeedCrew {
  callsign: string;
  name: string;
  role: string;
  log: string;
  /** Commander signs in with the bridge PIN only. */
  passwordLogin: boolean;
}

function seedCrew(config: StationConfig): SeedCrew[] {
  return [
    {
      callsign: "commander",
      name: "Commander Ilse Varga",
      role: "commander",
      log: "Day 412. Bridge access is still on the four-digit PIN Ops issued at launch. Rotating it is on the list. The list is long.",
      passwordLogin: false,
    },
    {
      callsign: "ops",
      name: "Lt. Teodor Mbeki",
      role: "officer",
      log: "Docking schedule rotated again. Freighter Halcyon is three hours late and blaming us.",
      passwordLogin: true,
    },
    {
      callsign: "chief",
      name: "Chief Engineer Amara Sol",
      role: "engineer",
      log: `Archive override. Keep this private: ${config.flags.a01}`,
      passwordLogin: true,
    },
    {
      callsign: "medic",
      name: "Dr. Kenji Halvorsen",
      role: "medic",
      log: "Two more cases of hydroponics rash. Recommending gloves. Nobody will wear gloves.",
      passwordLogin: true,
    },
    {
      callsign: "cargo",
      name: "Quartermaster Rosa Ilunga",
      role: "quartermaster",
      log: "The sealed container stays off the public manifest search. Classified means classified.",
      passwordLogin: true,
    },
    {
      callsign: "comms",
      name: "Ensign Pell Arrowood",
      role: "comms",
      log: "Picked up the same garbled burst from sector 9 again. Logged it, filed it, ignored it.",
      passwordLogin: true,
    },
  ];
}

export function openStation(config: StationConfig): Station {
  const crew = new DatabaseSync(":memory:");
  crew.exec(`
    CREATE TABLE crew (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      callsign TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      password_hash TEXT,
      private_log TEXT NOT NULL DEFAULT '',
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      chits INTEGER NOT NULL DEFAULT 100
    );
    CREATE TABLE shift_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      crew_id INTEGER NOT NULL,
      duty_code TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'assigned',
      UNIQUE (crew_id, duty_code)
    );
  `);
  const insertCrew = crew.prepare(
    "INSERT INTO crew (callsign, name, role, password_hash, private_log) VALUES (?, ?, ?, ?, ?)",
  );
  for (const member of seedCrew(config)) {
    // Seed crew passwords are random per boot. Nobody is meant to know them.
    const hash = member.passwordLogin ? hashPassword(randomBytes(24).toString("base64url")) : null;
    insertCrew.run(member.callsign, member.name, member.role, hash, member.log);
  }

  return { crew };
}

type Row = Record<string, unknown>;

export function toCrewMember(row: Row): CrewMember {
  return {
    id: Number(row.id),
    callsign: String(row.callsign),
    name: String(row.name),
    role: String(row.role),
    privateLog: String(row.private_log ?? ""),
    joinedAt: String(row.joined_at),
  };
}
