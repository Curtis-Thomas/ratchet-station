import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 32);
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

export function verifyPassword(password: string, stored: string | null): boolean {
  if (!stored) return false;
  const [saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
  return timingSafeEqual(expected, actual);
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

interface Session {
  crewId: number;
  expiresAt: number;
}

export class Sessions {
  readonly #sessions = new Map<string, Session>();
  readonly #ttlMs: number;
  readonly #max: number;
  readonly #perCrew: number;

  constructor(ttlMs = 8 * 60 * 60 * 1000, max = 20_000, perCrew = 200) {
    this.#ttlMs = ttlMs;
    this.#max = max;
    this.#perCrew = perCrew;
  }

  create(crewId: number): string {
    // Each crew member keeps at most #perCrew sessions, so logging in many times
    // as one account cannot evict everybody else's sessions.
    let mine = 0;
    let oldestMine: string | undefined;
    for (const [token, session] of this.#sessions) {
      if (session.crewId !== crewId) continue;
      mine += 1;
      oldestMine ??= token;
    }
    if (mine >= this.#perCrew && oldestMine !== undefined) this.#sessions.delete(oldestMine);
    if (this.#sessions.size >= this.#max) this.#sweep();
    if (this.#sessions.size >= this.#max) {
      const oldest = this.#sessions.keys().next().value;
      if (oldest !== undefined) this.#sessions.delete(oldest);
    }
    const token = randomBytes(32).toString("base64url");
    this.#sessions.set(token, { crewId, expiresAt: Date.now() + this.#ttlMs });
    return token;
  }

  get(token: string | undefined): number | undefined {
    if (!token) return undefined;
    const session = this.#sessions.get(token);
    if (!session) return undefined;
    if (session.expiresAt < Date.now()) {
      this.#sessions.delete(token);
      return undefined;
    }
    return session.crewId;
  }

  destroy(token: string | undefined): void {
    if (token) this.#sessions.delete(token);
  }

  #sweep(): void {
    const now = Date.now();
    for (const [token, session] of this.#sessions) {
      if (session.expiresAt < now) this.#sessions.delete(token);
    }
  }
}

export class RateLimiter {
  readonly #hits = new Map<string, { count: number; resetAt: number }>();
  readonly #max: number;
  readonly #windowMs: number;
  readonly #maxKeys: number;

  constructor(max: number, windowMs: number, maxKeys = 50_000) {
    this.#max = max;
    this.#windowMs = windowMs;
    this.#maxKeys = maxKeys;
  }

  /** Records a hit for key. Returns false once the key is over its limit. */
  hit(rawKey: string): boolean {
    const key = rawKey.slice(0, 64);
    const now = Date.now();
    const entry = this.#hits.get(key);
    if (!entry || entry.resetAt < now) {
      if (this.#hits.size >= this.#maxKeys) this.#sweep(now);
      this.#hits.set(key, { count: 1, resetAt: now + this.#windowMs });
      return true;
    }
    entry.count += 1;
    return entry.count <= this.#max;
  }

  #sweep(now: number): void {
    for (const [key, entry] of this.#hits) {
      if (entry.resetAt < now) this.#hits.delete(key);
    }
    if (this.#hits.size >= this.#maxKeys) this.#hits.clear();
  }
}
