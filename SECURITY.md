# Security policy

Ratchet Station is **meant** to be hacked. Vulnerabilities in the station application are the game: claim them publicly with a [hack claim issue](https://github.com/Curtis-Thomas/ratchet-station/issues/new?template=hack-claim.yml), following the [rules of engagement](./RULES.md).

This policy is for everything **outside** the game.

## Report privately

Use GitHub private vulnerability reporting:

<https://github.com/Curtis-Thomas/ratchet-station/security/advisories/new>

Do not open a public issue for these:

- A way out of the station's container, or into the server, its operating system or other ports.
- A weakness in how flags are generated, stored or injected that lets you read them without exploiting the station.
- Problems with the GitHub Actions workflows, the release or deploy pipeline, or this repository's configuration.
- Vulnerabilities in the project site on GitHub Pages.

Include what you found, steps to reproduce and the impact you expect.

## Response

One volunteer maintains this project, so these are best-effort targets:

- Acknowledgement within about 7 days.
- A fix or mitigation for confirmed issues as soon as practical. Containment issues take priority over everything else, and the frontier may be taken offline until they are fixed.
- Reporters are credited in the advisory and the hall of fame unless they prefer not to be.

## Supported versions

Only the current frontier and the latest `main` are supported. Older versions are deliberately left vulnerable as practice levels. Run them only on your own machine.
