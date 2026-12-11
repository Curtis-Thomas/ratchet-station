export const REPO = "https://github.com/Curtis-Thomas/ratchet-station";
export const HARDENED_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

export type Difficulty = "easy" | "medium" | "hard" | "insane";
export type VersionStatus = "frontier" | "retired";

export interface FirstBlood {
  handle: string;
  claimIssue: number;
  capturedAt: string;
}

export interface Flag {
  id: string;
  owasp: string;
  category: string;
  target: string;
  difficulty: Difficulty;
  sha256: string | null;
  firstBlood: FirstBlood | null;
}

export interface Version {
  version: string;
  status: VersionStatus;
  launchedAt: string | null;
  flags: Flag[];
}

export interface Legend {
  handle: string;
  version: string;
  claimIssue: number;
  brokeAt: string;
  daysHeld: number;
}

export interface GameData {
  frontierUrl: string | null;
  versions: Version[];
  legends: Legend[];
}

const DIFFICULTIES = new Set<string>(["easy", "medium", "hard", "insane"]);

function fail(path: string, expected: string): never {
  throw new Error(`frontier.json: ${path} should be ${expected}`);
}
function obj(value: unknown, path: string): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) fail(path, "an object");
  return value as Record<string, unknown>;
}
function str(value: unknown, path: string): string {
  if (typeof value !== "string" || value === "") fail(path, "a non-empty string");
  return value;
}
function optStr(value: unknown, path: string): string | null {
  return value === null ? null : str(value, path);
}
function date(value: unknown, path: string): string {
  const s = str(value, path);
  if (Number.isNaN(Date.parse(s))) fail(path, "an ISO date");
  return s;
}
function int(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0)
    fail(path, "a whole number");
  return value;
}
function arr(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) fail(path, "an array");
  return value;
}

/** Validates frontier.json, so a typo fails the build instead of the page. */
export function parseGameData(input: unknown): GameData {
  const root = obj(input, "root");
  const versions = arr(root.versions, "versions").map((v, i): Version => {
    const p = `versions[${i}]`;
    const o = obj(v, p);
    const status = str(o.status, `${p}.status`);
    if (status !== "frontier" && status !== "retired")
      fail(`${p}.status`, '"frontier" or "retired"');
    return {
      version: str(o.version, `${p}.version`),
      status,
      launchedAt: o.launchedAt === null ? null : date(o.launchedAt, `${p}.launchedAt`),
      flags: arr(o.flags, `${p}.flags`).map((f, j): Flag => {
        const fp = `${p}.flags[${j}]`;
        const fo = obj(f, fp);
        const difficulty = str(fo.difficulty, `${fp}.difficulty`);
        if (!DIFFICULTIES.has(difficulty)) fail(`${fp}.difficulty`, "easy, medium, hard or insane");
        const sha256 = optStr(fo.sha256, `${fp}.sha256`);
        if (sha256 !== null && !/^[0-9a-f]{64}$/.test(sha256))
          fail(`${fp}.sha256`, "64 hex characters");
        let firstBlood: FirstBlood | null = null;
        if (fo.firstBlood !== null) {
          const b = obj(fo.firstBlood, `${fp}.firstBlood`);
          firstBlood = {
            handle: str(b.handle, `${fp}.firstBlood.handle`),
            claimIssue: int(b.claimIssue, `${fp}.firstBlood.claimIssue`),
            capturedAt: date(b.capturedAt, `${fp}.firstBlood.capturedAt`),
          };
        }
        return {
          id: str(fo.id, `${fp}.id`),
          owasp: str(fo.owasp, `${fp}.owasp`),
          category: str(fo.category, `${fp}.category`),
          target: str(fo.target, `${fp}.target`),
          difficulty: difficulty as Difficulty,
          sha256,
          firstBlood,
        };
      }),
    };
  });
  if (versions.filter((v) => v.status === "frontier").length > 1) {
    fail("versions", "an array with at most one frontier");
  }
  const legends = arr(root.legends, "legends").map((l, i): Legend => {
    const p = `legends[${i}]`;
    const o = obj(l, p);
    return {
      handle: str(o.handle, `${p}.handle`),
      version: str(o.version, `${p}.version`),
      claimIssue: int(o.claimIssue, `${p}.claimIssue`),
      brokeAt: date(o.brokeAt, `${p}.brokeAt`),
      daysHeld: int(o.daysHeld, `${p}.daysHeld`),
    };
  });
  return { frontierUrl: optStr(root.frontierUrl, "frontierUrl"), versions, legends };
}

export interface VersionState {
  launched: boolean;
  /** Days from launch to the first valid capture, or to now if none yet. */
  daysUnbroken: number;
  broken: boolean;
  /** Held for HARDENED_DAYS. Breaking a hardened version makes a Legend. */
  hardened: boolean;
}

export function versionState(version: Version, now: Date): VersionState {
  if (!version.launchedAt)
    return { launched: false, daysUnbroken: 0, broken: false, hardened: false };
  const falls = version.flags
    .map((f) => f.firstBlood?.capturedAt)
    .filter((d): d is string => d !== undefined)
    .map((d) => Date.parse(d))
    .sort((a, b) => a - b);
  const firstFall = falls[0];
  const end = firstFall ?? now.getTime();
  const daysUnbroken = Math.max(0, Math.floor((end - Date.parse(version.launchedAt)) / DAY_MS));
  return {
    launched: true,
    daysUnbroken,
    broken: firstFall !== undefined,
    hardened: daysUnbroken >= HARDENED_DAYS,
  };
}

export interface HallEntry {
  handle: string;
  version: string;
  flag: Flag;
  capturedAt: string;
  claimIssue: number;
}

export function hallOfFame(data: GameData): HallEntry[] {
  return data.versions
    .flatMap((v) =>
      v.flags.flatMap((flag) =>
        flag.firstBlood
          ? [
              {
                handle: flag.firstBlood.handle,
                version: v.version,
                flag,
                capturedAt: flag.firstBlood.capturedAt,
                claimIssue: flag.firstBlood.claimIssue,
              },
            ]
          : [],
      ),
    )
    .sort((a, b) => Date.parse(b.capturedAt) - Date.parse(a.capturedAt));
}
