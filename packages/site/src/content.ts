// Copy shared by the page, its structured data and the files crawlers read
// (llms.txt, sitemap). Public: nothing here may hint at a frontier vulnerability.

export const SITE_URL = "https://ratchetstation.dev/";
export const SITE_TITLE = "Ratchet Station: an open-source hacking target that only gets tighter";
export const SITE_DESCRIPTION =
  "Ratchet Station is a free, open-source, deliberately vulnerable web app with a live target. Hack the frontier, capture an OWASP Top 10 (2025) flag, claim first blood, and the next version ships harder.";

export interface Faq {
  q: string;
  a: string;
}

export const FAQ: Faq[] = [
  {
    q: "What is Ratchet Station?",
    a: "Ratchet Station is a free, open-source, deliberately vulnerable web application themed as an orbital station. One version, the frontier, runs live on the internet with real flags hidden behind vulnerabilities from the OWASP Top 10 (2025). Players capture flags, claim them on GitHub, and the maintainer patches each hole so the next version is harder.",
  },
  {
    q: "Is it legal to hack Ratchet Station?",
    a: "Yes, within the rules of engagement. The station app on the frontier is in scope and the rules include a safe-harbour statement. The server, its host, other ports, GitHub and other players are out of scope, as are denial of service and social engineering.",
  },
  {
    q: "How is it different from DVWA, Juice Shop or a CTF?",
    a: "Most vulnerable apps are static: once the solutions are public, the challenge is gone. Ratchet Station ratchets. Every captured flag is patched with a regression test and the next version goes live harder, so the target keeps evolving with its players. Unlike a timed CTF, the frontier stays live until it falls.",
  },
  {
    q: "How do I capture and claim a flag?",
    a: "Read the source on GitHub, practise against a local copy with dummy flags, then attack the live frontier. When you find a flag, open a hack-claim issue with the flag and your steps. The flag is checked against its published SHA-256 hash, and the earliest valid claim for each flag takes first blood.",
  },
  {
    q: "What do I win?",
    a: "Bragging rights. First blood puts your handle in the hall of fame. If a version holds for 90 days it is declared hardened, and whoever breaks a hardened version becomes a Legend.",
  },
  {
    q: "Do I need to install anything?",
    a: "No. You can attack the live frontier from a browser with any tools you like, keeping it under about ten requests a second. To practise first, run any version locally with Docker; local copies carry dummy flags.",
  },
  {
    q: "I am new to web hacking. Where do I start?",
    a: "Start with the challenges marked easy, read the OWASP Top 10 (2025) category each one belongs to, and run the station locally so you can read the code while you test. Retired versions stay playable with their write-ups linked.",
  },
];
