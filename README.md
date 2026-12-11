# Ratchet Station

**You hack it. We patch it. It only gets tighter.**

Ratchet Station is an open-source, deliberately vulnerable orbital station that evolves with its players. Every version has flags hidden behind real vulnerabilities from the [OWASP Top 10 (2025)](https://owasp.org/Top10/). The first person to capture a flag from the live frontier and claim it gets **first blood**. Then the maintainer patches the hole, and the next version goes live, harder than the last.

A version that holds for 90 days is declared **hardened**. Whoever breaks a hardened version becomes a **Legend**.

> Status: under construction. The first frontier (v1) is not live yet.

## How it works

1. **Read the code.** Everything is open source; white-box hacking is the point.
2. **Practise locally.** Run any version with Docker. Local copies carry dummy flags.
3. **Attack the frontier.** Real flags exist only on the live station. Stay within the [rules of engagement](./RULES.md).
4. **Claim it.** Open a [hack claim](https://github.com/Curtis-Thomas/ratchet-station/issues/new?template=hack-claim.yml). The earliest valid claim wins.
5. **Watch it ratchet.** Your exploit becomes a patch, a regression test and an entry in the hall of fame.

## v1 challenges

| Flag | OWASP 2025 | Where |
| --- | --- | --- |
| Crew login | A07 Authentication Failures | The station's crew sign-in |
| Crew records and airlock | A01 Broken Access Control | Records and controls you shouldn't reach |
| Cargo manifest | A05 Injection | The cargo search |

## Contribute

There are no pull requests here. Everything happens through issues: hack claims, challenge ideas, write-ups of retired versions and game bugs. See [CONTRIBUTING.md](./CONTRIBUTING.md). New to hacking? Look for [`good-first-hack`](https://github.com/Curtis-Thomas/ratchet-station/labels/good-first-hack).

## Project

- [Rules of engagement](./RULES.md): what you may and may not attack.
- [Security policy](./SECURITY.md): reporting real problems outside the game.
- [Governance](./GOVERNANCE.md) and [Code of Conduct](./CODE_OF_CONDUCT.md).
- [Design](./docs/explanation/design.md): how versions, flags and claims work.

MIT licensed. Old versions are vulnerable on purpose. Never deploy them anywhere public.
