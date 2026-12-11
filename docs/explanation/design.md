# Design

The decisions behind Ratchet Station, made at project start (December 2026).

## The loop

Players hack the live frontier and claim flags through issues. The maintainer verifies each claim, ships a patch with a regression test, rotates the flags and deploys the next version. Every version is harder than the last: the ratchet only turns one way.

## Versions and levels

- Every patch release is a tagged version (`v1`, `v2`, …) and a Docker image.
- **Frontier:** the newest version, running live. Only frontier flags can be claimed.
- **Retired versions** stay playable locally as practice levels, with their write-ups linked from the site.
- **Hardened:** a frontier version that stays unbroken for **90 days**. Whoever breaks a hardened version becomes a **Legend**.

## Flags

- One flag per vulnerability category, each with its own first blood. v1 has three: A01 Broken Access Control, A05 Injection and A07 Authentication Failures (OWASP Top 10, 2025).
- Format: `RATCHET{<random>}`, with at least 128 bits of randomness, generated at deploy time and injected into the frontier only. Flags never enter git or CI logs.
- Every deploy publishes the **SHA-256 of each flag** in its deploy record. Anyone, including the claim-verifier agent, can check a claimed flag against that record without the plaintext ever being stored anywhere public.
- Local and CI builds use fixed dummy flags.

## Claims

- Public issue form: version, flag, capture time, steps, write-up.
- The earliest valid claim per flag (by issue creation time) gets `first-blood`. Later valid claims get `status:late`.
- Once a flag is posted publicly it is spent. The patch and the next deploy rotate it anyway.

## Hosting

- **Project site:** GitHub Pages hosts the landing page, rules, hall of fame, levels and write-ups.
- **Frontier:** a dedicated Hetzner VPS running nothing but the station container behind TLS on port 443.
- **Practice:** `docker run` any tagged version locally.

## Containment

Attacks are limited to the station application (see [`RULES.md`](../../RULES.md)), but an injection bug can still give a player code execution inside the container. So the container is built to contain them:

- Rootless, non-root user, all Linux capabilities dropped, `no-new-privileges`.
- **No outbound network:** the container can answer requests but cannot open connections.
- Read-only root filesystem; a small tmpfs for scratch; the database is rebuilt from a seed on every reset.
- CPU, memory and process-count limits.
- Automatic reset every few hours, and on every deploy.
- A Hetzner Cloud Firewall, outside the server (so Docker can't bypass it), allows only 443, 80 for certificates and redirects, and SSH from the maintainer's IP with key login only.

## Contribution model

Only the maintainer changes the code. Pull requests from others are closed automatically with pointers to the four issue forms: hack claim, challenge idea, write-up and game bug.

## Maintainer tooling

Claude Code skills and agents in `.claude/`:

- `/today`: daily triage covering claims, frontier health, issues and stats.
- `/wrap`: closes a session.
- `/patch`: turns a verified claim into a fix, a regression test, a version bump, new flags and a hall-of-fame entry.
- `claim-verifier` agent: reproduces a claim locally and checks the flag hash against the deploy record.
- `challenge-designer` agent: drafts new levels from challenge ideas.

A human approves every verdict, deploy, label and comment.
