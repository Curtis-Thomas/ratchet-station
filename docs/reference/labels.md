# Labels

Defined in [`.github/labels.yml`](../../.github/labels.yml) and synced by the `labels` workflow.

| Label | Meaning | Added by |
| --- | --- | --- |
| `type:hack-claim` | A claimed frontier capture | Issue form |
| `type:challenge-idea` | An idea for a future level | Issue form |
| `type:writeup` | Walkthrough of a retired version | Issue form |
| `type:game-bug` | Site, setup or docs broken (not a hack) | Issue form |
| `type:docs`, `type:chore` | Maintenance | Maintainer |
| `status:needs-triage` | Not looked at yet | Issue forms |
| `status:verifying` | Claim being reproduced | Maintainer |
| `status:needs-info` | Waiting on the author | Maintainer |
| `status:valid` | Claim verified | Maintainer, after `claim-verifier` |
| `status:invalid` | Flag or steps didn't verify | Maintainer |
| `status:late` | Valid, but first blood was already taken | Maintainer |
| `status:patched` | Fixed in a released version | `/patch` |
| `first-blood` | Earliest valid claim for a flag on a version | Maintainer, from race order |
| `legend` | Broke a version unbroken for 90+ days | Maintainer |
| `good-first-hack` | A good starting point for beginners | Maintainer |
| `pinned` | A pinned invitation or announcement; the stale bot never closes it | Maintainer |
| `difficulty:easy` … `difficulty:insane` | Challenge difficulty | Maintainer |
| `owasp:A01-access-control`, `owasp:A05-injection`, `owasp:A07-authentication` | OWASP Top 10 (2025) category | Maintainer |
| `security` | Real issue outside the game | Maintainer |
| `help wanted` | Extra attention is welcome | Maintainer |
| `good first issue` | Good for newcomers; listed on GitHub's contribute page | Maintainer |
| `accessibility` | Barrier affecting people with disabilities | Maintainer |
| `dependencies` | Dependabot | Dependabot |
| `stale` | No recent activity (claims are exempt) | Stale workflow |

Add new `owasp:*` labels to `labels.yml` when a version introduces a new category.
