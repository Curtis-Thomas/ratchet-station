// Build-time render (see scripts/prerender.mjs). Crawlers and AI answer
// engines get the full page as static HTML; the browser then re-renders it
// with the current date.
import { renderToString } from "react-dom/server";
import { App } from "./App";
import { FAQ, SITE_DESCRIPTION, SITE_TITLE, SITE_URL } from "./content";
import raw from "./data/frontier.json";
import { HARDENED_DAYS, hallOfFame, parseGameData, REPO, versionState } from "./data/model";

export function render(now = new Date()): string {
  return renderToString(<App now={now} />);
}

export function structuredData(): object {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}#website`,
        name: "Ratchet Station",
        url: SITE_URL,
        description: SITE_DESCRIPTION,
        inLanguage: "en",
      },
      {
        "@type": "SoftwareSourceCode",
        name: "Ratchet Station",
        description: SITE_TITLE,
        codeRepository: REPO,
        url: SITE_URL,
        license: "https://opensource.org/licenses/MIT",
        programmingLanguage: "TypeScript",
        keywords:
          "vulnerable web application, OWASP Top 10 2025, capture the flag, CTF, web security, penetration testing practice",
        isAccessibleForFree: true,
      },
      {
        "@type": "FAQPage",
        mainEntity: FAQ.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
  };
}

// https://llmstxt.org: a plain summary for language models, with the live
// frontier state so answers about "is it still unbroken?" stay current.
export function llmsTxt(now = new Date()): string {
  const data = parseGameData(raw);
  const frontier = data.versions.find((v) => v.status === "frontier");
  const lines = [
    "# Ratchet Station",
    "",
    `> ${SITE_DESCRIPTION}`,
    "",
    "You hack it. We patch it. It only gets tighter. Every version has flags hidden behind real vulnerabilities from the OWASP Top 10 (2025). The earliest valid claim for each flag takes first blood. A version that holds for 90 days is hardened; whoever breaks a hardened version becomes a Legend.",
    "",
  ];
  if (frontier) {
    const state = versionState(frontier, now);
    lines.push(
      "## Current frontier",
      "",
      `- Version: ${frontier.version}${data.frontierUrl ? ` at ${data.frontierUrl}` : ""}`,
      `- Days unbroken: ${state.daysUnbroken} of ${HARDENED_DAYS}`,
      ...frontier.flags.map(
        (f) =>
          `- ${f.target} (${f.owasp} ${f.category}, ${f.difficulty}): ${f.firstBlood ? `first blood by ${f.firstBlood.handle}` : "unclaimed"}`,
      ),
      "",
    );
  }
  const hall = hallOfFame(data);
  lines.push(
    "## Links",
    "",
    `- [Source code and issues](${REPO}): everything is open source; contributions happen through issues.`,
    `- [Rules of engagement](${REPO}/blob/main/RULES.md): what is in and out of scope, plus safe harbour.`,
    `- [Claim a flag](${REPO}/issues/new?template=hack-claim.yml)`,
    `- [Design](${REPO}/blob/main/docs/explanation/design.md): how versions, flags and claims work.`,
    `- [Game data](${REPO}/blob/main/packages/site/src/data/frontier.json): versions, flag hashes and first bloods.`,
    "",
    "## FAQ",
    "",
    ...FAQ.flatMap((f) => [`### ${f.q}`, "", f.a, ""]),
    `Hall of fame entries: ${hall.length}.`,
    "",
  );
  return lines.join("\n");
}
