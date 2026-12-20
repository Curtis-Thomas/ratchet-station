# @ratchet-station/station

The deliberately vulnerable Ratchet Station target. **Every vulnerability in the current version is intentional.** See [`../../docs/explanation/design.md`](../../docs/explanation/design.md).

## Run it locally (practice mode, dummy flags)

```bash
pnpm --filter @ratchet-station/station dev
# http://localhost:8080 — the bridge PIN is printed on startup
```

Local and test builds use fixed dummy flags like `RATCHET{dummy-a01-local-practice-flag}`. Only the live frontier carries real flags, injected from environment variables at deploy time.

## Run it in Docker

```bash
docker build -f packages/station/Dockerfile -t ratchet-station .
docker run --rm -p 8080:8080 -e NODE_ENV=development -e COMMANDER_PIN=1234 ratchet-station
```

## Tests

`pnpm --filter @ratchet-station/station test` runs the public suite in `src/`: functionality, access-control checks that should hold, and containment. The exploit proofs for the *current* frontier live in `private/` (gitignored) and run only on the maintainer's machine. When a vulnerability is patched, its proof becomes a public regression test here.

## Layout

| File | Role |
| --- | --- |
| `src/config.ts` | Flags and PIN from the environment; refuses to start in production with dummy flags. |
| `src/db.ts` | Crew database and seed. |
| `src/cargo.ts` | Cargo manifest in a worker thread (so a runaway query can be killed). |
| `src/shifts.ts` | Station duty roster and the stores locker price. |
| `src/auth.ts` | Password hashing, sessions, rate limiters. |
| `src/app.ts` | Hono routes. |
| `src/pages.ts`, `src/assets.ts` | Server-rendered HTML, CSS and client JS. |
