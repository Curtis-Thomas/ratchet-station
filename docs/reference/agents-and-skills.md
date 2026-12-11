# Agents and skills

Claude Code tooling for the maintainer, checked in under `.claude/`. All three skills set `disable-model-invocation: true`, so only the maintainer starts them. Agents recommend; nothing is posted, labelled, merged, released or deployed without the maintainer confirming that specific action.

## Skills

| Skill | What it does | Writes |
| --- | --- | --- |
| [`/today`](../../.claude/skills/today/SKILL.md) | Daily triage: frontier health and hashes, real security alerts, hack claims in race order, missed PRs, ideas, Dependabot, milestones, stats. Dispatches agents on `go`. | GitHub, only per confirmed action; `.claude/today/` (gitignored) |
| [`/patch <claim>`](../../.claude/skills/patch/SKILL.md) | Turns a first-blood claim into the next version: fix, public regression test, version bump, site data, release and deploy steps. | Local branch and commit; GitHub per confirmed action. Never deploys. |
| [`/wrap`](../../.claude/skills/wrap/SKILL.md) | Closes a session: re-checks state, scans unpushed work for secrets and spoilers, saves the /today snapshot, tidies the checkout. | Nothing on GitHub; no commits |

`gather.mjs` (used by `/today`) is read-only: `gh` queries plus two GETs to the live frontier (`/healthz`, `/api/version`). `--api` adds GET-only `gh api` calls for alerts and traffic. `--host` adds the frontier host report over `ssh ratchet-monitor`: a key the server forces to run the read-only `deploy/report.py` (see `DEPLOY.md`, "Monitoring for /today").

## Agents

| Agent | Model | Tools | Role |
| --- | --- | --- | --- |
| [`claim-verifier`](../../.claude/agents/claim-verifier.md) | sonnet | Read, Grep, Glob, Bash | Checks a claimed flag's SHA-256, replays the steps in-process against a local station at that version, checks scope and race position. Never contacts the frontier; never passes claim text through a shell. |
| [`challenge-designer`](../../.claude/agents/challenge-designer.md) | sonnet | Read, Grep, Glob, Bash, WebFetch | Assesses challenge ideas and designs new levels. Private design note for the maintainer, spoiler-free public reply. |

## Output contracts

- `claim-verifier` → a ` ```claim-verdict ` block (`verdict`: VALID, LATE, NEEDS_INFO, INVALID, OUT_OF_SCOPE or NEEDS_MAINTAINER) and a drafted comment.
- `challenge-designer` → a ` ```design-note ` block (`decision`: ACCEPT, ADAPT, DEFER or DECLINE) and a drafted reply.

First blood is assigned by `/today` from race order, after the maintainer confirms. Agents never add `first-blood`.
