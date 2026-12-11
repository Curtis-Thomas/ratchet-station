# Contributing to Ratchet Station

Ratchet Station grows through its players. You hack it, and the maintainer patches it, so every version is harder than the one before. **Contributions arrive as issues, not pull requests.** Only the maintainer changes the code, so every patch stays part of the game. Pull requests from others are closed automatically (within about 15 minutes) with a pointer back here.

## Ways to contribute

| You want to… | Open | Credit |
| --- | --- | --- |
| Claim a flag you captured on the live frontier | [Hack claim](https://github.com/Curtis-Thomas/ratchet-station/issues/new?template=hack-claim.yml) | First blood on the hall of fame, `first-blood` label, named in the patch notes |
| Suggest a new vulnerability or level | [Challenge idea](https://github.com/Curtis-Thomas/ratchet-station/issues/new?template=challenge-idea.yml) | Named in the release that ships it |
| Share a walkthrough of a retired version | [Write-up](https://github.com/Curtis-Thomas/ratchet-station/issues/new?template=writeup.yml) | Linked from the site's level page |
| Report something broken (site, Docker setup, docs) | [Game bug](https://github.com/Curtis-Thomas/ratchet-station/issues/new?template=game-bug.yml) | Thanked in the fix |

Real security problems outside the game go privately through [SECURITY.md](./SECURITY.md).

## New to web hacking?

Start with issues labelled [`good-first-hack`](https://github.com/Curtis-Thomas/ratchet-station/labels/good-first-hack), and with the **retired versions**. Each one runs locally with Docker and has a known, patched vulnerability you can learn from. Their write-ups are linked from the project site.

## How a claim is handled

1. You open a hack claim. Its creation time is your timestamp.
2. The maintainer reproduces your steps against the version that was live (`status:verifying`).
3. If the flag and steps verify, the claim is labelled `status:valid`, and the earliest valid claim per flag gets `first-blood`. Later valid claims for the same flag get `status:late`, still with thanks.
4. The maintainer ships a patch and a regression test, rotates the flags, and deploys the next version. The claim is labelled `status:patched` and linked from the release.

Read the [rules of engagement](./RULES.md) before you start. Claims that relied on out-of-scope attacks are void.

## Code of conduct

Everyone taking part follows the [Code of Conduct](./CODE_OF_CONDUCT.md). Be generous to beginners: everyone on the hall of fame started somewhere.
