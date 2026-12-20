<p align="center">
  <a href="https://ratchetstation.dev"><img src="./docs/assets/banner.png" alt="Ratchet Station: You hack it. We patch it. It only gets tighter." width="840" /></a>
</p>

<p align="center">
  <a href="https://frontier.ratchetstation.dev"><img alt="Frontier status" src="https://img.shields.io/website?url=https%3A%2F%2Ffrontier.ratchetstation.dev%2Fhealthz&label=frontier%20v1&up_message=live&down_message=down&style=flat-square" /></a>
  <a href="https://owasp.org/Top10/"><img alt="OWASP Top 10 (2025)" src="https://img.shields.io/badge/OWASP-Top%2010%20(2025)-f5a524?style=flat-square" /></a>
  <a href="https://github.com/Curtis-Thomas/ratchet-station/issues?q=label%3Afirst-blood"><img alt="First bloods" src="https://img.shields.io/github/issues-search/Curtis-Thomas/ratchet-station?query=label%3Afirst-blood&label=first%20bloods&color=8b0000&style=flat-square" /></a>
  <a href="./LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-3ccf91?style=flat-square" /></a>
</p>

<p align="center">
  <a href="https://frontier.ratchetstation.dev"><b>Attack the frontier</b></a> ·
  <a href="https://ratchetstation.dev">Scoreboard</a> ·
  <a href="./RULES.md">Rules</a> ·
  <a href="https://github.com/Curtis-Thomas/ratchet-station/issues/new?template=hack-claim.yml">Claim a flag</a>
</p>

# Ratchet Station

**You hack it. We patch it. It only gets tighter.**

Ratchet Station is a free, open-source, deliberately vulnerable web app with a **live target**. Every version hides flags behind real vulnerabilities from the [OWASP Top 10 (2025)](https://owasp.org/Top10/). The first person to capture a flag from the live frontier and claim it gets **first blood**. Then the hole is patched, and the next version goes live, harder than the last.

A version that holds for 90 days is declared **hardened**. Whoever breaks a hardened version becomes a **Legend**.

> **Frontier v1 is live, and all three flags are still unclaimed.** The first names in the hall of fame are up for grabs.

## Why it's different

DVWA, Juice Shop and most CTFs are static: once the write-ups exist, the challenge is spent. Ratchet Station **ratchets**. Every captured flag becomes a patch and a regression test, and the station keeps evolving with its players. There's no timer: the frontier stays live until it falls.

## How it works

1. **Read the code.** Everything is open source. White-box hacking is the point.
2. **Practise locally.** Run any version with Docker. Local copies carry dummy flags.
3. **Attack the frontier.** Real flags exist only on the live station. Stay within the [rules of engagement](./RULES.md).
4. **Claim it.** Open a [hack claim](https://github.com/Curtis-Thomas/ratchet-station/issues/new?template=hack-claim.yml). Flags are checked against their published SHA-256 hashes, and the earliest valid claim wins.
5. **Watch it ratchet.** Your exploit becomes a patch, a regression test and your name in the [hall of fame](https://ratchetstation.dev/#hall).

## v1 challenges

| Flag | OWASP 2025 | Difficulty | Where |
| --- | --- | --- | --- |
| Crew records | A01 Broken Access Control | easy | Records you shouldn't be able to read |
| Cargo manifest | A05 Injection | easy | The cargo search |
| Bridge access | A07 Authentication Failures | medium | The commander's console |

New to web hacking? Start with the easy flags and look for [`good-first-hack`](https://github.com/Curtis-Thomas/ratchet-station/labels/good-first-hack).

## Run it locally

```sh
git clone https://github.com/Curtis-Thomas/ratchet-station.git && cd ratchet-station
docker build -f packages/station/Dockerfile -t ratchet-station .
docker run --rm -p 8080:8080 -e NODE_ENV=development ratchet-station
```

Then open http://localhost:8080. In practice mode the random bridge PIN is printed in the startup log; pass `-e COMMANDER_PIN=1234` to fix it yourself.

Tested on Linux and on macOS (Apple silicon). On Apple silicon Docker Desktop builds the `linux/amd64` image under emulation automatically, so the same commands work unchanged. The first build takes a few minutes while it downloads the base image and dependencies.

## Contribute

There are no pull requests here. Everything happens through issues: [hack claims](https://github.com/Curtis-Thomas/ratchet-station/issues/new?template=hack-claim.yml), [challenge ideas](https://github.com/Curtis-Thomas/ratchet-station/issues/new?template=challenge-idea.yml), [write-ups](https://github.com/Curtis-Thomas/ratchet-station/issues/new?template=writeup.yml) of retired versions and [game bugs](https://github.com/Curtis-Thomas/ratchet-station/issues/new?template=game-bug.yml). See [CONTRIBUTING.md](./CONTRIBUTING.md).

If you like the idea, a ⭐ helps other hackers find the station.

## Project

- [Rules of engagement](./RULES.md): what you may and may not attack.
- [Security policy](./SECURITY.md): reporting real problems outside the game.
- [Governance](./GOVERNANCE.md) and [Code of Conduct](./CODE_OF_CONDUCT.md).
- [Design](./docs/explanation/design.md): how versions, flags and claims work.

MIT licensed. Old versions are vulnerable on purpose. Never deploy them anywhere public.
