# A09 challenge idea: the ship's log records a secret

Status: pitch only, drafted for issue #18. Nothing here is implemented in v1. The
current station has no ship's log page, no audit log route and no A09 flag, and this
file contains no hint about any v1 frontier vulnerability. It is written as a filled-in
challenge idea (see `.github/ISSUE_TEMPLATE/challenge-idea.yml`) so that the maintainer
can submit or adapt it for a future version. Building anything from it is a maintainer
decision, and any detailed design belongs in the maintainer's private notes, not here.

## Form fields

- **Title:** Idea: The ship's log records a secret it should never have written down
- **OWASP category:** A09 Security Logging and Alerting Failures
- **Intended difficulty:** Easy
- **Suggested target name:** Ship's log

## The idea

In a future version, give the station a ship's log for signed-in crew: a simple
recent-activity list (time, who, what happened, outcome) fed by an in-memory audit
log, in the same spirit as the crew roster that signed-in visitors can already read
in v1. Being able to open that page is by design, so walking through the door is not
the challenge. The flaw is what the logger writes down. Routine entries summarise a
cargo search or a sign-in, but a seeded archive-sync maintenance job appends its
message verbatim, including the sync token Ops uses to reconcile sealed records.
That token is this version's flag, planted in the log at boot in the same
seeded-data style v1 already uses, and the logger keeps the whole message instead
of a safe summary.

A player therefore only does ordinary things. They register as a visitor, sign in,
open the ship's log, and use its text filter to find the `archive-sync` line buried
among routine searches and sign-ins. That line is the flag, and it appears nowhere
else. The flag fits its target because a ship's log is supposed to create
accountability: this station instead writes a vault token into the record every
visitor can read, and nothing about the entry would alert anyone that a secret had
just been exposed. The station leaks more than it records, which is the A09 failure
in one page.

This stays an A09 challenge rather than a repeat of the v1 categories. The fix is
not to lock the page behind the commander (that would make it an access-control
story): it is to stop logging secrets in the first place, recording actor, action
and outcome only, never tokens, passwords or PINs. A regression test after a future
patch would check that normal activity still appears in the log while neither the
flag nor any credential the player submitted does. The maintainer's design would
also need to keep every other flag in that version, plus passwords, PINs and
session tokens, out of log messages, so this page is a path to the A09 flag only.

Containment needs no change. The log would live in memory like the seeded crew and
cargo data, reset on restart, and need no files or outbound network. Reading it is
a read-only effect, so it cannot degrade the station for other players, and the
list should be capped and filtered the way the cargo search already is.

Difficulty is easy on purpose: registering, signing in and filtering a text list
are the same moves v1 teaches, and reading the future source shows which job writes
the sensitive line. The one idea a player has to learn is the A09 one, that a log
should be judged by what got written into it, not only by who can open it.

## References

- OWASP Top 10 (2025), linked from issue #18: https://owasp.org/Top10/
- CWE-532, Insertion of Sensitive Information into Log File (the logging half of
  this category; the monitoring half is why nobody notices the exposure).
