import { describe, expect, it } from "vitest";
import { FAQ } from "./content";
import raw from "./data/frontier.json";
import { llmsTxt, render, structuredData } from "./entry-server";

const now = new Date("2027-01-01T00:00:00Z");

describe("prerender", () => {
  it("renders the whole page, FAQ included, as static HTML", () => {
    const html = render(now);
    expect(html).toContain("It only gets tighter.");
    expect(html).toContain('id="faq"');
    for (const f of FAQ) expect(html).toContain(f.q);
  });

  it("emits valid JSON-LD with one question per FAQ entry", () => {
    const data = JSON.parse(JSON.stringify(structuredData())) as {
      "@graph": { "@type": string; mainEntity?: unknown[] }[];
    };
    const types = data["@graph"].map((n) => n["@type"]);
    expect(types).toEqual(["WebSite", "SoftwareSourceCode", "FAQPage"]);
    expect(data["@graph"][2]?.mainEntity).toHaveLength(FAQ.length);
  });

  it("writes llms.txt with the current frontier and every flag", () => {
    const txt = llmsTxt(now);
    expect(txt.startsWith("# Ratchet Station\n")).toBe(true);
    const frontier = raw.versions.find((v) => v.status === "frontier");
    if (frontier) {
      expect(txt).toContain(`Version: ${frontier.version}`);
      for (const f of frontier.flags) expect(txt).toContain(f.target);
    }
  });

  it("never publishes a flag hash or flag value in llms.txt", () => {
    const txt = llmsTxt(now);
    expect(txt).not.toMatch(/[0-9a-f]{64}/);
    expect(txt).not.toMatch(/RATCHET\{/);
  });
});
