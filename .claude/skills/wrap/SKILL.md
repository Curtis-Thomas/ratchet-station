---
name: wrap
description: Closes a maintainer session on Ratchet Station, usually one that started with /today and kept going (claim verdicts, a /patch, a deploy). It re-checks what happened, lists what's still open and whose it is, checks that no spoilers or secrets are about to leave the machine, saves the /today snapshot, records lasting decisions in memory, and leaves the checkout clean on main. No GitHub writes, no commits, no deploys.
argument-hint: "[note to carry into tomorrow]"
disable-model-invocation: true
allowed-tools: Bash(node .claude/skills/today/gather.mjs --commit-snapshot) Bash(git status *) Bash(git branch *) Bash(git log *) Bash(git diff *) Bash(git fetch --prune) Bash(git switch main) Bash(git pull --ff-only) Bash(git check-ignore *) Bash(gh pr view *) Bash(gh issue view *) Bash(gh run list *) Bash(gh release view *)
---

# /wrap: close the session

You are closing the maintainer's session on `Curtis-Thomas/ratchet-station`. Optional note from the maintainer: `$ARGUMENTS`.

## Hard limits

- **No GitHub writes** (comment, label, close, merge, release), **no pushes, no commits, no `git stash`, no deploys.** Anything still to do goes under "waiting on you".
- Local branch deletion only after one explicit OK for the whole list.
- Stop background processes this session started (a dev server, a local station used for verification) and say so. Leave others alone.

## Step 1: check the facts (read-only)

Confirm the current state of everything you'll mention: `gh issue view <n> --json state,labels,url`, `gh pr view <n> --json state,mergedAt,url`, `gh run list --branch main --limit 5` (say "running", not "green", while CI runs), and `gh release view <tag>` after a `/patch`.

Then:

```bash
git fetch --prune
git status --short --branch
git branch -vv
```

## Step 2: secrets and spoilers check

Before anything else is left for the maintainer to push, check:

- `git check-ignore packages/station/private/VULNS.md packages/station/private/exploits.test.ts deploy/.env` prints all three paths (they're ignored).
- `git diff origin/main --stat` and `git log origin/main..HEAD --format=%s` for unpushed work: no file under `private/`, no `.env`, no `RATCHET{` string other than the dummy flags, and no commit message that describes an **unpatched** vulnerability.

Report problems at the top of the summary as `!!` lines. Don't fix them yourself.

## Step 3: tidy the checkout

- Clean tree on a branch whose PR is merged: `git switch main`, `git pull --ff-only`.
- Clean tree on `main`: `git pull --ff-only`.
- Uncommitted changes, or unpushed commits: don't switch; list them under "waiting on you".
- Local branches with `[gone]` upstreams and a merged PR: list them and ask once whether to delete them all.

## Step 4: save the snapshot

```bash
node .claude/skills/today/gather.mjs --commit-snapshot
```

`no-current-run` means no /today ran: say "no /today snapshot to save".

## Step 5: memory

Save only lasting decisions or facts a future session needs and the repo doesn't record: a rules change agreed but not yet written, a claim dispute and how it was settled, a recurring problem with the frontier. Never save flags, the PIN, or exploit details. Most sessions add nothing.

## Step 6: summary (one screen, ~15 lines)

```text
/wrap · Tue 12 Jan · /today snapshot saved

done
  claim #12   VALID, first blood v1 A01 for @nova            <url>
  claim #14   LATE (A01 already taken by #12)                <url>
  v2          tagged and released, frontier redeployed, verify.sh passed   <url>

waiting on you
  release v2  publish the flag hashes in the release notes
  idea #13    decide: v3 candidate or decline

frontier  v2 up · 0 days unbroken · hashes match
local     main @ 4ff9082, clean
memory    nothing new
tomorrow  <maintainer's note, if any>
```

One line per item, a URL for anything posted or released, absolute dates, empty sections left out. If nothing happened: "Quiet session, nothing to report", and still show `frontier` and `local`.
