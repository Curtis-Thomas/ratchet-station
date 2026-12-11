# Governance

Ratchet Station has one maintainer, [@Curtis-Thomas](https://github.com/Curtis-Thomas), who has the final say on scope, versions, verdicts on claims and what ships. That describes how the project works today; disagreement in public, with reasons, is welcome.

## Decisions

- **Claims** are judged by reproducing them against the version that was live. The verdict and its reasoning are posted on the claim issue. Ties go to the earlier issue creation time.
- **New levels** come from challenge ideas and the maintainer's roadmap. Accepted ideas are credited.
- **The rules** live in [`RULES.md`](./RULES.md). Changes are made there, in public.
- Only the maintainer changes the code. That keeps every patch part of the game, and keeps flags and deploy credentials in one pair of hands.

## AI agents

The maintainer uses AI agents (Claude Code) to help verify claims, draft patches, design levels and triage issues. Their configuration is checked into `.claude/`.

- Agents recommend; they draft verdicts, patches and comments.
- **A human approves every verdict, deploy, label and comment** before it happens. Agents never post, deploy or close anything on their own.
- Agents never see production flags. Claims are verified by reproducing them locally and comparing the flag against the deploy record.

## Changes to this document

Open an issue. The maintainer decides.
