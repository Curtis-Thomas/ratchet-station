import { CopyButton } from "./components/CopyButton";
import { Difficulty } from "./components/Difficulty";
import { RatchetWheel } from "./components/RatchetWheel";
import { FAQ } from "./content";
import raw from "./data/frontier.json";
import { HARDENED_DAYS, hallOfFame, parseGameData, REPO, versionState } from "./data/model";

const data = parseGameData(raw);
const issue = (template: string) => `${REPO}/issues/new?template=${template}`;
const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

const RUN_LOCALLY = `git clone ${REPO}.git && cd ratchet-station
docker build -f packages/station/Dockerfile -t ratchet-station .
docker run --rm -p 8080:8080 -e NODE_ENV=development ratchet-station`;

export function App({ now = new Date() }: { now?: Date }) {
  const frontier = data.versions.find((v) => v.status === "frontier");
  const state = frontier ? versionState(frontier, now) : undefined;
  const retired = data.versions.filter((v) => v.status === "retired");
  const hall = hallOfFame(data);
  const legendHandles = new Set(data.legends.map((l) => `${l.handle}@${l.version}`));

  let caption = "No frontier is live right now.";
  if (frontier && state) {
    if (!state.launched)
      caption = `${frontier.version} is being prepared. Launch date coming soon.`;
    else if (state.broken)
      caption = `${frontier.version} fell after ${state.daysUnbroken} days. The patch is on its way.`;
    else if (state.hardened)
      caption = `${frontier.version} is hardened. Whoever breaks it becomes a Legend.`;
    else
      caption = `${frontier.version} has held for ${state.daysUnbroken} ${state.daysUnbroken === 1 ? "day" : "days"}. At ${HARDENED_DAYS} it is hardened.`;
  }

  return (
    <>
      <a className="skip" href="#top">
        Skip to content
      </a>
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Ratchet Station, back to top">
          Ratchet Station
        </a>
        <nav aria-label="Sections">
          <a href="#frontier">Frontier</a>
          <a href="#hall">Hall of fame</a>
          <a href="#rules">Rules</a>
          <a href="#contribute">Contribute</a>
          <a href="#faq">FAQ</a>
          <a href={REPO}>GitHub</a>
        </nav>
      </header>

      <main id="top" tabIndex={-1}>
        <section className="hero">
          <div className="hero-copy">
            <h1>
              <span>You hack it.</span>
              <span>We patch it.</span>
              <span className="accent">It only gets tighter.</span>
            </h1>
            <p className="lede">
              Ratchet Station is an open-source, deliberately vulnerable orbital station built on
              the OWASP Top 10 (2025). Capture a flag from the live frontier and claim it for{" "}
              <strong>first blood</strong>. Every exploit becomes a patch, and the next version goes
              live harder than the last.
            </p>
            <div className="ctas">
              {data.frontierUrl ? (
                <a className="button" href={data.frontierUrl}>
                  Attack the frontier
                </a>
              ) : (
                <span className="button button-off" aria-disabled="true">
                  Frontier launching soon
                </span>
              )}
              <a className="button button-ghost" href={`${REPO}/blob/main/RULES.md`}>
                Read the rules
              </a>
              <a className="button button-ghost" href={REPO}>
                Read the code
              </a>
            </div>
          </div>
          {frontier && state && (
            <RatchetWheel
              days={state.daysUnbroken}
              label={`Frontier ${frontier.version}`}
              caption={caption}
            />
          )}
        </section>

        {frontier && (
          <section id="frontier" className="panel">
            <div className="panel-head">
              <h2>Frontier {frontier.version}</h2>
              {state?.launched && frontier.launchedAt && (
                <p className="stamp">Live since {formatDate(frontier.launchedAt)}</p>
              )}
            </div>
            <p className="muted">
              One flag per category. The earliest valid claim for each flag takes first blood. Flags
              rotate on every deploy, and local copies only carry dummies.
            </p>
            <table className="stack">
              <thead>
                <tr>
                  <th scope="col">Target</th>
                  <th scope="col">OWASP 2025</th>
                  <th scope="col">Difficulty</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {frontier.flags.map((f) => (
                  <tr key={f.id}>
                    <th scope="row" className="target">
                      {f.target}
                    </th>
                    <td data-label="OWASP 2025">
                      <span>
                        <span className="owasp">{f.owasp.replace(":2025", "")}</span> {f.category}
                      </span>
                    </td>
                    <td data-label="Difficulty">
                      <Difficulty level={f.difficulty} />
                    </td>
                    <td data-label="Status">
                      {f.firstBlood ? (
                        <a
                          className="status status-blood"
                          href={`${REPO}/issues/${f.firstBlood.claimIssue}`}
                        >
                          First blood: {f.firstBlood.handle}
                        </a>
                      ) : (
                        <span className="status status-open">unclaimed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {frontier.flags.some((f) => f.sha256) && (
              <details className="disclosure hashes">
                <summary>Flag hashes, to check a claim</summary>
                <p className="muted">
                  Each flag's SHA-256. Hash what you captured and compare before you claim.
                </p>
                <ul>
                  {frontier.flags.map((f) => (
                    <li key={f.id}>
                      <span className="hash-id">{f.owasp.replace(":2025", "")}</span>
                      <code>{f.sha256 ?? "not deployed"}</code>
                      {f.sha256 && (
                        <CopyButton text={f.sha256} label={`Copy the ${f.owasp} hash`} />
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <a className="button" href={issue("hack-claim.yml")}>
              Claim a flag
            </a>
          </section>
        )}

        <section className="panel">
          <h2>How it works</h2>
          <ol className="steps">
            <li>
              <strong>Read the code.</strong> Everything is open source. White-box hacking is the
              point.
            </li>
            <li>
              <strong>Practise locally.</strong> Run any version with Docker. Local copies carry
              dummy flags.
            </li>
            <li>
              <strong>Attack the frontier.</strong> Real flags exist only on the live station,
              within the rules.
            </li>
            <li>
              <strong>Claim it.</strong> Open a hack-claim issue. The earliest valid claim wins.
            </li>
            <li>
              <strong>Watch it ratchet.</strong> Your exploit becomes a patch, a regression test and
              your name in the hall of fame.
            </li>
          </ol>
        </section>

        <section id="hall" className="panel">
          <h2>Hall of fame</h2>
          {data.legends.length > 0 && (
            <ul className="legends">
              {data.legends.map((l) => (
                <li key={`${l.handle}@${l.version}`}>
                  <span className="legend-mark">Legend</span> {l.handle} broke {l.version} after{" "}
                  {l.daysHeld} days.{" "}
                  <a href={`${REPO}/issues/${l.claimIssue}`}>Claim #{l.claimIssue}</a>
                </li>
              ))}
            </ul>
          )}
          {hall.length === 0 ? (
            <div className="empty">
              <p>No first blood yet. The first name here could be yours.</p>
              {data.frontierUrl && (
                <a className="button button-ghost" href={data.frontierUrl}>
                  Attack the frontier
                </a>
              )}
            </div>
          ) : (
            <table className="stack">
              <thead>
                <tr>
                  <th scope="col">Handle</th>
                  <th scope="col">Version</th>
                  <th scope="col">Flag</th>
                  <th scope="col">Captured</th>
                </tr>
              </thead>
              <tbody>
                {hall.map((e) => (
                  <tr key={`${e.version}-${e.flag.id}`}>
                    <th scope="row" className="target">
                      {legendHandles.has(`${e.handle}@${e.version}`) && (
                        <span className="legend-mark">Legend</span>
                      )}{" "}
                      <a href={`${REPO}/issues/${e.claimIssue}`}>{e.handle}</a>
                    </th>
                    <td data-label="Version">{e.version}</td>
                    <td data-label="Flag">
                      <span>
                        <span className="owasp">{e.flag.owasp.replace(":2025", "")}</span>{" "}
                        {e.flag.target}
                      </span>
                    </td>
                    <td data-label="Captured">{formatDate(e.capturedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="panel">
          <h2>Levels</h2>
          <p className="muted">
            Retired versions stay playable on your own machine, with their vulnerabilities known and
            their write-ups linked. Start here if you are new.
          </p>
          {retired.length === 0 ? (
            <div className="empty">
              <p>No retired versions yet. v1 retires when its first flag falls.</p>
            </div>
          ) : (
            <ul className="levels">
              {retired.map((v) => (
                <li key={v.version}>
                  <strong>{v.version}</strong>
                  <span className="muted">{v.flags.map((f) => f.owasp).join(", ")}</span>
                  <a href={`${REPO}/tree/${v.version}`}>Source</a>
                  <a href={`${REPO}/issues?q=label%3Atype%3Awriteup+${v.version}`}>Write-ups</a>
                </li>
              ))}
            </ul>
          )}
          <div className="terminal">
            <div className="terminal-bar">
              <span>Run any version locally</span>
              <CopyButton text={RUN_LOCALLY} label="Copy the commands to run the station locally" />
            </div>
            <pre>
              <code>{RUN_LOCALLY}</code>
            </pre>
          </div>
        </section>

        <section id="rules" className="panel">
          <h2>Rules of engagement</h2>
          <div className="columns">
            <div>
              <h3 className="in">In scope</h3>
              <ul className="scope scope-in">
                <li>The station app on the frontier, over HTTPS on port 443</li>
                <li>The source code, and your own local copy</li>
                <li>
                  Any tool: proxies, scanners, fuzzers, scripts (keep it under ~10 requests a
                  second)
                </li>
              </ul>
            </div>
            <div>
              <h3 className="out">Out of scope</h3>
              <ul className="scope scope-out">
                <li>The server, its other ports, the host and the hosting provider</li>
                <li>GitHub, this repo, the maintainer's accounts and other players</li>
                <li>Denial of service and social engineering</li>
              </ul>
            </div>
          </div>
          <p className="callout">
            Got code execution? Take the flag and stop.{" "}
            <a href={`${REPO}/blob/main/RULES.md`}>Full rules and safe harbour</a>
          </p>
        </section>

        <section id="contribute" className="panel">
          <h2>Contribute</h2>
          <p className="muted">
            No pull requests. Everything happens through issues, and every contribution is credited.
          </p>
          <div className="hatches">
            <a className="hatch hatch-primary" href={issue("hack-claim.yml")}>
              <strong>Hack claim</strong>
              <span>Captured a frontier flag? Claim first blood.</span>
            </a>
            <a className="hatch" href={issue("challenge-idea.yml")}>
              <strong>Challenge idea</strong>
              <span>Suggest the next vulnerability or level.</span>
            </a>
            <a className="hatch" href={issue("writeup.yml")}>
              <strong>Write-up</strong>
              <span>Teach others how a retired version fell.</span>
            </a>
            <a className="hatch" href={issue("game-bug.yml")}>
              <strong>Game bug</strong>
              <span>The site or setup is broken (not a hack).</span>
            </a>
          </div>
          <p className="muted">
            New to web hacking? Look for the{" "}
            <a href={`${REPO}/labels/good-first-hack`}>good-first-hack</a> label.
          </p>
        </section>

        <section id="faq" className="panel">
          <h2>Questions</h2>
          <div className="faq">
            {FAQ.map((f) => (
              <details key={f.q} className="disclosure">
                <summary>
                  <h3>{f.q}</h3>
                </summary>
                <p className="answer">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer>
        <p className="footer-note">
          Ratchet Station is MIT licensed. Old versions are vulnerable on purpose: never deploy them
          publicly.
        </p>
        <nav className="footer-links" aria-label="Project">
          <a href={REPO}>Source on GitHub</a>
          <a href={`${REPO}/blob/main/RULES.md`}>Rules</a>
          <a href={`${REPO}/security/policy`}>Report a real security problem</a>
        </nav>
      </footer>
    </>
  );
}
