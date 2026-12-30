# Intent: Proven interoperability and Bifrost deprecation

Author: Diego Sampaio. Status: accepted.

## Problem

The end-to-end suite runs against Openfire 5.1.2 in its default configuration through the
compose stack (`yarn test:e2e:stack`,
[operations.md](../operations.md#running-the-end-to-end-suite)). Prosody and per-peer
results are not covered, so running the suite against any other peer still means building
that environment from scratch. The suite runs only on an engineer's machine, so a pull
request is merged on its author's word that it was run ([README.md](../README.md#the-loop)).
Meanwhile the Matrix-bridge XMPP integration (Bifrost, `Federation_XMPP_*`) is still the
documented alternative ([compliance.md](../compliance.md), XEP-0114), with nothing telling
an administrator that the project decided it is not the production path and will be
decommissioned.

## Proposed outcome

- One command brings up Rocket.Chat, the XMPP server service and the chosen peers (Prosody,
  Openfire or both) from a compose file, already configured to federate with Rocket.Chat,
  and runs the end-to-end suite against each of them.
- CI runs the end-to-end suite the same way, against Openfire, so a requirement that stops
  holding there is caught without anyone running the suite by hand.
- Every implemented requirement in [specs/](../specs/) that a real peer can exercise is
  proven against Openfire first, then Prosody, this way, with the results recorded per peer
  and per test. A requirement no peer can trigger is covered by unit tests instead.
- The Bifrost XMPP path is deprecated: it keeps working, native federation is presented as
  the XMPP offering, and administrators who use Bifrost get a migration note.

## Affected users and systems

- Engineers running the suite and reviewing its pull requests; administrators federating
  with those servers; Rocket.Chat users of the Bifrost path.
- `tests/end-to-end/` and [operations.md](../operations.md#running-the-end-to-end-suite);
  the CI workflows; [README.md](../README.md#the-loop) and
  [architecture.md](../architecture.md), which say the suite is not part of CI;
  [compliance.md](../compliance.md) (the XEP-0114 note refers to the bridge, and an Interop
  section links the per-peer results); [operations.md](../operations.md),
  [architecture.md](../architecture.md) and
  [docs/features/xmpp-server.md](../../../../../docs/features/xmpp-server.md), which present
  the bridge without saying it is deprecated.
- The Matrix federation appservice and its `Federation_XMPP_*` settings, outside this
  package.

## Constraints

- The compose setup that runs on a developer's machine is the one CI runs: there is no
  second way to set the servers up.
- CI runs the end-to-end suite on every pull request, as it runs Rocket.Chat's own
  end-to-end suite.
- The CI run of the end-to-end suite is not a required check: a failure does not block a
  merge. Pull requests from forks run it too: the license CI gives every pull
  request is not a secret and carries the federation modules. A failed run is for anyone on
  the team to act on.
- CI runs the suite against Openfire only: Prosody as well would add too much CI time, so it
  is proven by running the suite by hand.
- The suite keeps working against servers it did not set up, as it does today.
- Openfire, the server the one named prospect runs and the load-test reference in
  [scale-and-availability](scale-and-availability.md), is the peer federation must work
  with; Prosody follows. Each is proven at its latest stable version, and the results
  record the exact one. The list of versions can grow when needed, such as when a
  customer runs a specific one. Prosody 0.12, out of support since June 2026, is not tested.
- No setting of Openfire or Prosody is changed to run the tests against it, beyond what
  federating with Rocket.Chat and the suite's own accounts and rooms need.
- Removing the Bifrost path is not part of this intent. It happens in Rocket.Chat 10.0, the
  next major version.
- Proprietary servers (Isode M-Link, MindLink, and JChat, which cannot be freely obtained to
  test against) are out of scope for this phase. JChat is checked later through a partner.
- Results live in this package as `docs/interop/<peer>.md`, one file per peer, linked from
  [compliance.md](../compliance.md). Each records the
  peer version with its image digest, the Rocket.Chat commit and the date, and
  one row per test, end-to-end, unit and integration: its name, which carries the
  requirement it proves, whether it passed, failed or was skipped, and the `D` entry for a skipped
  test that pins a defect. A requirement can be proven by several tests, so it has no row
  of its own. A script produces the file from the test reporter output of a run, so
  nothing is typed by hand; a person runs it
  and opens the pull request that updates the file. CI never writes it. Results come only
  from runs of the compose setup: a run against servers the suite did not set up produces
  none.
- Inside the compose setup each container gets network aliases for its domain and its
  `conference.` subdomain, and there are no SRV records: both sides fall back to A records
  on port 5269. An init container generates a private CA per run and issues the certificates
  every service trusts; no certificate or key is committed.

## Open questions

- **Q1** ~~Which versions of Prosody and Openfire?~~ The latest stable version of
  each: see Constraints.
- **Q2** ~~Where are the per-peer results kept: a column per peer in
  [compliance.md](../compliance.md), or a separate interop report?~~ One file per peer: see
  Constraints.
- **Q3** ~~How are certificates and name resolution provided inside the compose setup: a
  generated private CA, `XMPP_DNS_OVERRIDES`, or the compose network's DNS?~~ Network
  aliases and a private CA per run: see Constraints.
- **Q4** ~~What does Bifrost cover that native federation does not yet, and is that a
  blocker for retiring it?~~ Nothing that blocks retiring it: see Proposed outcome and, for
  when it is removed, Constraints.
- **Q5** ~~Does JChat, which is in the estate but not in scope, count as proprietary?~~ Yes:
  see Constraints.
