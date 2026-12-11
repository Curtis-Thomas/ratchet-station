import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { App } from "./App";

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

  it("links every issue form", () => {
    for (const t of ["hack-claim", "challenge-idea", "writeup", "game-bug"])
      expect(html).toContain(`template=${t}.yml`);
  });

  it("does not offer an attack link before launch", () => {
    expect(html).toContain("Frontier launching soon");
  });
});
