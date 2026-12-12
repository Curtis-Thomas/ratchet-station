import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { App } from "./App";
import raw from "./data/frontier.json";

describe("App", () => {
  const html = renderToString(<App now={new Date("2027-01-01T00:00:00Z")} />);

  it("renders the pitch, frontier and every section", () => {
    expect(html).toContain("It only gets tighter.");
    for (const id of ["frontier", "hall", "rules", "contribute"])
      expect(html).toContain(`id="${id}"`);
  });

  it("lists the v1 flags as unclaimed", () => {
    expect(html).toContain("Cargo manifest");
    expect(html.match(/unclaimed/g)?.length).toBe(3);
  });

  it("shows difficulty as a gauge and labels every stacked cell", () => {
    expect(html).toContain("gauge gauge-medium");
    expect(html.match(/class="on"/g)?.length).toBe(4); // medium (2) + easy (1) + easy (1)
    for (const label of ["OWASP 2025", "Difficulty", "Status"])
      expect(html).toContain(`data-label="${label}"`);
  });

  it("offers a way in when the hall of fame is empty", () => {
    if (raw.versions.every((v) => v.flags.every((f) => !f.firstBlood)))
      expect(html).toContain("The first name here could be yours.");
  });

  it("links every issue form", () => {
    for (const t of ["hack-claim", "challenge-idea", "writeup", "game-bug"])
      expect(html).toContain(`template=${t}.yml`);
  });

  // Follows the live record: before launch there is no attack link, after it
  // the button points at the frontier.
  it("offers the attack link only once the frontier is live", () => {
    if (raw.frontierUrl) {
      expect(html).toContain(`href="${raw.frontierUrl}"`);
      expect(html).not.toContain("Frontier launching soon");
    } else {
      expect(html).toContain("Frontier launching soon");
    }
  });
});
