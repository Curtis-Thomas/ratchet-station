# Rules of engagement

Ratchet Station is a deliberately vulnerable application. You are invited to attack it, within these rules. Breaking them voids any claim and may get your handle removed from the hall of fame and banned from the issue tracker.

## In scope

- **The station application** on the live frontier, reached over HTTPS on port 443 at the frontier URL published on the project site: its web pages, its HTTP API and its logic.
- **The source code** in this repository. Read it, run it locally, diff versions: white-box hacking is the point.
- **Your own local copy**, which you may do anything you like to.

Any tool is allowed against in-scope targets: proxies, scanners, fuzzers, custom scripts, AI assistants. Keep automated traffic under about **10 requests per second**.

## Out of scope

- The **server itself**: SSH, any port other than 443, the operating system, the container runtime, and the host behind the container.
- **Hetzner** or any other hosting provider's infrastructure, and the domain's DNS and registrar.
- **GitHub**: this repository, its Actions, its GitHub Pages site, and the maintainer's accounts.
- **Other players**: their sessions, accounts, machines and claims.
- **Denial of service** of any kind: floods, resource exhaustion, deliberately crashing or wiping the station to block others.
- **Social engineering** and phishing of anyone, and anything physical.

## If you get code execution

Some vulnerabilities can give you code execution inside the station's container. That counts as a capture. Then:

1. Take the flag and stop.
2. Do not try to escape the container, reach the host, pivot to other systems, persist, install anything, or use the station to attack, scan or send traffic anywhere else.
3. Do not delete or deface data beyond what the exploit needed. The station resets every few hours anyway.

The container has no outbound network access, a read-only filesystem and resource limits. Weaknesses in that containment are **not** part of the game: report them privately (see below) and they will be credited.

## Claiming

- Open a [hack claim issue](https://github.com/Curtis-Thomas/ratchet-station/issues/new?template=hack-claim.yml) with the flag, steps and a write-up.
- The **earliest valid claim** for each flag on each version wins first blood. The issue's creation time decides.
- Flags rotate on every deploy. Flags from local copies are dummies and never verify.
- **Flags are for players.** The maintainer and the project's own agents know where the vulnerabilities are, so they never file hack claims and never take first blood. Their playtesting happens on local copies only.
- A version that stays unbroken for **90 days** is declared hardened. Whoever breaks a hardened version becomes a **Legend**.

## Real security problems

If you find something outside the game (a way into the server or host, a container escape, a problem with the CI, the repository or the project site), report it privately through [GitHub private vulnerability reporting](https://github.com/Curtis-Thomas/ratchet-station/security/advisories/new). See [SECURITY.md](./SECURITY.md).

## Safe harbour

If you act in good faith and stay within these rules, the maintainer considers your testing of the in-scope targets authorised, will not pursue or support legal action against you for it, and will say so publicly if anyone asks.

This authorisation comes only from the maintainer and covers only the in-scope targets. It cannot authorise anything against third parties such as the hosting provider or GitHub. You are responsible for complying with the laws where you are.

The maintainer may change these rules. Changes are made in this file, so its git history is the record.
