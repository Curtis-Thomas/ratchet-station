# Run the claim loop

From a hack claim to the next frontier version. All GitHub writes and the deploy wait for your confirmation.

1. **`/today`** lists unverified claims, earliest first, with the race leader for each flag marked.
2. Reply **`go`**. `claim-verifier` checks each claim's flag hash, replays its steps locally, checks the rules and the race.
3. Confirm the actions you want. The earliest `VALID` claim per flag gets `status:valid` and `first-blood`; later valid ones get `status:late`.
4. **`/patch <claim>`** reproduces the exploit, writes the fix and a public regression test, retires the vulnerability in the private register, bumps the version and updates `frontier.json` (hall of fame and legend check included).
5. Confirm push, PR, merge and the release, one at a time.
6. **Deploy** on the host by following [`DEPLOY.md`](../../DEPLOY.md) "Ship the next version". Paste the flag hash lines from `new-flags.sh` back to Claude.
7. Confirm the launch-record PR (launch date, flag hashes, frontier URL), then the claim comment and `status:patched`.
8. **`/wrap`**, and back up `packages/station/private/`.
