import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { StationConfig } from "./config.js";

// Partner stations relay bursts in the standard format: AES-256-CBC under the
// station relay key with the all-zero IV, so either end can decode a burst.
// The relay check accepts a burst only when its padding is well formed.

const RELAY_IV = Buffer.alloc(16);
const MAX_BURST_BYTES = 1024;

export interface Burst {
  id: string;
  origin: string;
  receivedAt: string;
  sealed: boolean;
  ciphertext: string;
}

export type RelayResult = "accepted" | "bad-padding" | "malformed";

interface BurstSeed {
  id: string;
  origin: string;
  receivedAt: string;
  sealed: boolean;
  plaintext: string;
}

function burstSeeds(config: StationConfig): BurstSeed[] {
  return [
    {
      id: "burst-214",
      origin: "Sector 9 buoy",
      receivedAt: "Day 412, 06:14 station time",
      sealed: false,
      plaintext:
        "Station notice: the hydroponics deck smell is the algae protein, again. Gloves remain available and unworn.",
    },
    {
      id: "burst-215",
      origin: "Freighter Halcyon",
      receivedAt: "Day 412, 09:02 station time",
      sealed: false,
      plaintext:
        "Halcyon to Ratchet: holding position as directed. ETA revised again, with apologies and fresh grievances.",
    },
    {
      id: "burst-216",
      origin: "Unknown relay",
      receivedAt: "Day 412, 11:47 station time",
      sealed: true,
      plaintext: `SEALED: ${config.flags.a04}`,
    },
  ];
}

export class CommsArchive {
  readonly #key = randomBytes(32);
  readonly #bursts: Burst[];

  constructor(config: StationConfig) {
    this.#bursts = burstSeeds(config).map(({ plaintext, ...rest }) => ({
      ...rest,
      ciphertext: this.#encrypt(plaintext),
    }));
  }

  bursts(): Burst[] {
    return this.#bursts.map((burst) => ({ ...burst }));
  }

  /** Checks a relayed burst. Returns how the relay responded to it. */
  relay(encoded: string): RelayResult {
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4 !== 0) {
      return "malformed";
    }
    const burst = Buffer.from(encoded, "base64");
    if (burst.length === 0 || burst.length % 16 !== 0 || burst.length > MAX_BURST_BYTES) {
      return "malformed";
    }
    try {
      const decipher = createDecipheriv("aes-256-cbc", this.#key, RELAY_IV);
      decipher.update(burst);
      decipher.final();
      return "accepted";
    } catch {
      return "bad-padding";
    }
  }

  #encrypt(plaintext: string): string {
    const cipher = createCipheriv("aes-256-cbc", this.#key, RELAY_IV);
    return Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]).toString("base64");
  }
}
