import { describe, expect, it } from "vitest";
import raw from "./frontier.json";
import { HARDENED_DAYS, hallOfFame, parseGameData, type Version, versionState } from "./model";

const flag = (id: string, capturedAt?: string) => ({
  id,
  owasp: "A01:2025",
  category: "Broken Access Control",
  target: "x",
  difficulty: "easy" as const,
  sha256: null,
  firstBlood: capturedAt ? { handle: `h-${id}`, claimIssue: 1, capturedAt } : null,
});
const version = (launchedAt: string | null, flags = [flag("a")]): Version => ({
  version: "v9",
  status: "frontier",
  launchedAt,
  flags,
});

describe("frontier.json", () => {
  it("is valid", () => {
    expect(() => parseGameData(raw)).not.toThrow();
  });

  it("rejects typos with a useful path", () => {
    const bad = structuredClone(raw) as { versions: { flags: { difficulty: string }[] }[] };
    const first = bad.versions[0]?.flags[0];
    if (first) first.difficulty = "trivial";
    expect(() => parseGameData(bad)).toThrow("versions[0].flags[0].difficulty");
  });

  it("rejects two frontiers", () => {
    const bad = structuredClone(raw) as { versions: unknown[] };
    bad.versions.push(bad.versions[0]);
    expect(() => parseGameData(bad)).toThrow("at most one frontier");
  });
});

describe("versionState", () => {
  const now = new Date("2027-03-01T00:00:00Z");

  it("is not launched without a launch date", () => {
    expect(versionState(version(null), now)).toMatchObject({ launched: false, daysUnbroken: 0 });
  });

  it("counts days unbroken up to now", () => {
    const s = versionState(version("2027-02-19T00:00:00Z"), now);
    expect(s).toMatchObject({ launched: true, daysUnbroken: 10, broken: false, hardened: false });
  });

  it("stops counting at the first capture", () => {
    const v = version("2027-02-01T00:00:00Z", [
      flag("a", "2027-02-20T00:00:00Z"),
      flag("b", "2027-02-04T12:00:00Z"),
    ]);
    expect(versionState(v, now)).toMatchObject({ daysUnbroken: 3, broken: true });
  });

  it(`hardens after ${HARDENED_DAYS} days`, () => {
    expect(versionState(version("2026-11-01T00:00:00Z"), now).hardened).toBe(true);
  });
});

describe("hallOfFame", () => {
  it("lists first bloods newest first", () => {
    const data = parseGameData(raw);
    data.versions = [
      version("2027-01-01T00:00:00Z", [
        flag("a", "2027-01-02T00:00:00Z"),
        flag("b", "2027-01-05T00:00:00Z"),
      ]),
    ];
    expect(hallOfFame(data).map((e) => e.handle)).toEqual(["h-b", "h-a"]);
  });
});
