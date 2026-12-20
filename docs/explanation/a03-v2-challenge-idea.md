# Pitch: A03 Software Supply Chain Failures for a future version

Status: proposal only. Nothing in this pitch is implemented in v1, and no
station code changes with it. To use it, open a
[challenge idea](https://github.com/Curtis-Thomas/ratchet-station/issues/new?template=challenge-idea.yml)
with the text below. If the maintainer accepts and builds it, the detailed
build notes belong in the private register in `packages/station/private/`,
and this file should be removed or rewritten before that version ships, so
nothing public points at a frontier vulnerability.

## The pitch (ready to paste into the challenge idea form)

Category: A03 Software Supply Chain Failures. Difficulty: Medium.

On a future cargo deck, search results are labelled by a small third-party
formatter plugin the station installs from a vendored update feed. The station
resolves that plugin by a floating version, never checks the publisher
signature or the integrity hash the feed displays, and passes its build
configuration into the plugin when it runs. The latest build in the feed is a
compromised vendor update. When a player previews search results with that
build, its ordinary label output carries the build stamp it was bundled with,
and that stamp holds the A03 flag: code the station trusted because the label
looked official. Pinning an exact version, verifying the signature, and
keeping configuration out of the plugin input would close the hole.

## How a player would find it

1. Browse the cargo deck the way visitors already do today, and notice the
   formatter version preview and the vendored feed behind it.
2. Read the open source, as white-box hacking is the point of the station.
   The loader accepts the floating version without verifying the signature
   or hash sitting in the feed metadata next to it.
3. Preview the manifest with the latest formatter build and read the flag
   off its build stamp.

The trigger is a normal UI action, not a payload, which keeps it clearly a
supply chain lesson rather than another access control or injection hole:
the station hurts itself by trusting the update, and the player only asks
for the trusted thing.

## Why it fits the station and its rules

The cargo deck is where the station already handles goods from outside
vendors, so a vendor update arriving through that deck feels native to the
world. A compromised trusted vendor is also the classic A03 scenario in the
[OWASP Top 10 (2025) entry for A03](https://owasp.org/Top10/2025/A03_2025-Software_Supply_Chain_Failures/):
components often run with the same privileges as the application itself, so
a bad build in a trusted component lands with full force.

It also fits inside the containment in `docs/explanation/design.md` without
relaxing anything. The container has no outbound network, so the feed would
be seeded or bundled with the version, the same way seed cargo rows ship in
`packages/station/src/cargo.ts`, rather than fetched live. A formatter
preview is a per-request, read-only action: it changes nothing for other
players, so there is no shared state to spoil and no denial of service
angle. If the maintainer builds the loader with the same short-lived child
process pattern the cargo manifest already uses, the plugin can be killed
on timeout and never touches the host.

Isolation needs care at build time, and the pitch only sketches it here.
The plugin child should receive the rows to format and nothing else that
matters: no other flags, no environment, no filesystem path back to the
main process. In the vulnerable build, the one piece of configuration it
should not have received is what puts the A03 flag in its bundled build
stamp, and a later patch
would take that input away, pin the version, and check the signature. The
public regression test that would ship with that patch is simply that
previewing the latest build no longer prints a stamp, and an unsigned or
hash-mismatched build is refused.

Difficulty is medium. Clicking the preview is easy once you know to look,
but finding it means tracing how a dependency gets resolved and noticing
that a displayed hash is never actually checked. Local practice builds
would use a dummy A03 flag formatted like the others in
`packages/station/src/config.ts`, never a real one.
