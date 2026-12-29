---
status: planned
standards: []
adrs: []
code: []
tests: []
---

# Spec: Interop certification

## Summary

An engineer brings up Rocket.Chat, the XMPP server service and Openfire, Prosody or both
with one command, and the end-to-end suite runs against each peer in the stack. CI does the same against
Openfire on every pull request. An administrator who federates with either server can read,
per peer, every test that ran against which version and when, each named after the
requirement it proves. An
administrator who uses the Matrix-bridge XMPP integration (Bifrost) is told it is deprecated
and that native federation replaces it; the bridge keeps working.

## Motivation

[intents/interop-certification.md](../intents/interop-certification.md). The suite runs only
against Openfire and only on an engineer's machine, so a pull request is merged on its
author's word, results per peer are recorded nowhere, and nothing tells an administrator that
the bridge is not the production path. Openfire is the peer federation must work with, so
CI runs the suite against it; Prosody is proven by hand.

## Behaviour

Every requirement here is a Rocket.Chat decision; none implements a standard.

**The stack**

- **R1** `yarn test:e2e:stack` MUST start Rocket.Chat in microservices mode,
  `xmpp-server-service` and the peers named by `--peer <peer>` from the package's compose
  setup, each peer already federating with Rocket.Chat, run the end-to-end suite against
  each of those peers in turn and tear the stack down. The peers are `openfire` and
  `prosody`, and the option is given once for each peer wanted, so one stack can run both. A peer named more than once runs once (Q8).
  Without the option the peer is Openfire, as before this spec. A peer the command does not
  know MUST make it exit with a non-zero status before anything is built or started.
- **R2** A stack runs the peers it was started with. Starting a stack MUST first remove a
  stack left running, and `--down` MUST remove one, whichever peers it runs. `--reload` and
  `--rebuild` MUST run the suite against the peers `--peer` names, as R1 does, without
  looking at which peers the stack runs: the engineer gives the options the stack was
  started with, or fewer to run against some of its peers. The command does the same thing
  whatever is running.
- **R3** The command MUST exit with a non-zero status when the stack cannot be started, when
  a service does not come up or when a test fails, and with zero otherwise. With several
  peers the suite MUST run against each of them even when a test failed against an earlier
  one, and the status is non-zero when any of those runs failed. When a service
  does not come up, a peer included, the suite runs against no peer (Q8). The options listed in
  [operations.md](../operations.md#the-openfire-stack) MUST work whichever peers `--peer`
  names.
- **R4** Inside the stack each server's domain and its `conference.` subdomain MUST be
  network aliases of the container that listens for S2S connections to it,
  `xmpp-server-service` for Rocket.Chat, with no SRV records, so each side reaches the other
  through an address lookup on port 5269.
- **R5** An init container MUST generate a private CA for each stack and issue from it the
  certificate of every XMPP domain in the stack; `xmpp-server-service`, each peer and the
  suite MUST trust that CA. No certificate or key of the stack is committed to the
  repository.
- **R6** This requirement lists everything that is set on a peer so that it federates with
  Rocket.Chat and the suite can run against it. The stack MUST NOT set anything else on
  Openfire or Prosody (Q3).
  - Both peers: the XMPP domain, the certificate of that domain, and the stack's CA as a
    trusted one, which federating with Rocket.Chat needs.
  - Openfire: its first-run setup is answered without a person, with the embedded database
    and an admin account, since it does not start otherwise. Registration, rooms and room
    archives are as Openfire ships them.
  - Prosody: in-band registration is open, since the suite registers its accounts in-band; a
    MUC component serves the `conference.` subdomain, since the suite creates rooms; and
    that component archives rooms and stamps their stanza ids, since the suite's cases on
    rooms with an archive need it.

**Peer versions**

- **R7** The compose setup MUST name an exact version of the Openfire peer and of the
  Prosody peer, so `yarn test:e2e:stack`, in CI and on an engineer's machine, runs against
  the same peer until a pull request changes that version. `yarn test:e2e:results` MUST
  instead run against the latest stable version of each server at the time it runs, pulled
  then, whatever version the compose setup names (Q10). This spec names no version, so it
  does not go stale; the version a results run used is in the results file (R13, Q3).

**Servers the suite did not set up**

- **R8** `yarn test:e2e` MUST keep running against a Rocket.Chat, an `xmpp-server-service`
  and an XMPP server that are already running, configured through the variables in
  [operations.md](../operations.md#running-the-end-to-end-suite), as before this spec.

**CI**

- **R9** CI MUST run the end-to-end suite against Openfire whenever it runs the Matrix
  federation suite: on a pull request, on a merge queue run, on a push to `develop` of a
  commit that did not already pass in the merge queue, and on a published release. A pull
  request from a fork runs it too, with the license CI gives every pull request.
- **R10** CI MUST bring the servers up through the command and the compose setup of R1.
  There is no second definition of the servers for CI.
- **R11** The CI run MUST NOT be a required check: when it fails, the run is shown as failed
  on the pull request and the pull request can still be merged. A failed run blocks nothing
  on any other event either: a merge queue run still merges and a release is still
  published (Q5).
- **R12** CI MUST NOT run the end-to-end suite against Prosody.

**Results**

- **R13** `docs/interop/<peer>.md`, one file per peer, MUST record the exact version of
  the peer the run was against, with its image digest, the Rocket.Chat version and commit, the date, and one row per test: every
  end-to-end test of the run against that peer, and every unit and integration test of the
  package. A row has the test's name, which carries the requirement it proves and is the
  titles of the `describe` blocks around the test, from the outermost in, followed by the
  test's own title, so two tests with the same title in one file stay apart (Q18), and its
  result, `passed`, `failed` or `skipped`; a skipped test that pins a defect also has its
  `D` entry. Rows are grouped under the path of the test file they come from, in the order
  the test reporter gives them, so a name that ends in `(R1)` without a slug is read
  against its file (Q11). A failed test keeps no file from being written, against either peer or among
  the unit and integration tests: each file records what ran, failures included, so anyone
  can read them (Q1).
- **R14** `yarn test:e2e:results` MUST produce the results files, and no other command
  does. It takes no option. It builds the images from the working tree, starts the stack of
  R1 with both peers, each at its latest stable version (R7), runs the whole end-to-end suite against each and tears the stack
  down; it runs the package's unit and integration tests once; and it writes each peer's
  file from the test reporter output of those runs. Nothing in the file is typed by hand. A
  person runs the command and opens the pull request that updates the files. Its exit
  status says whether the results were recorded, not whether the tests passed: zero when
  the files are written, failed tests included, and non-zero when they are not (Q9). When
  the stack cannot be started or a service does not come up, nothing ran (R3), so it MUST
  write no file, leaving the ones of an earlier run as they are (Q9). It MUST do the same
  when the stack came up but any of the runs, against either peer or of the unit and
  integration tests, ended without the reporter's full output, such as the test runner
  crashing or the person interrupting it: no file is written for any peer, not even for a
  peer whose run completed, and the status is non-zero (Q13). On a working
  tree where a tracked file other than the ones the command writes has uncommitted changes,
  it MUST exit with a non-zero status before building anything. It MUST do the same when
  the working tree has an untracked file that is not ignored, since the images are built
  from the working tree and the commit a file records would not have it (Q14). The files
  the command writes never stop it, tracked or untracked, since no image is built from
  them (Q17). It MUST do
  the same when `HEAD` is neither reachable from `origin/develop` nor the commit a tag
  points at, so the commit a file records outlives a squash merge (Q2). It reads
  `origin/develop` as the repository last fetched it and does not fetch, and any tag
  counts, whatever its name (Q16).
- **R15** A run against servers the suite did not set up (R8) MUST NOT produce a results
  file. CI MUST NOT write or update one.
- **R16** [compliance.md](../compliance.md) MUST have an Interop section that links each
  peer's results file and nothing else: the version and the date are in the results file
  only, so producing results never edits the matrix. The section is added with the first
  results files (Q1), in their pull request: the one edit of the matrix that comes with no
  spec or intent change (Q19).
- **R17** ~~The results files SHOULD be produced again before every Rocket.Chat release. A
  person does it, so a file can be older than the release; the commit and the peer version
  it records (R13) say what it stands for.~~ Removed (Q7): see Out of scope.

**Package documentation**

- **R18** Every document of the package that says the end-to-end suite is not part of CI,
  or runs only on an engineer's machine, MUST say instead that CI runs it against Openfire
  without blocking a merge. Every one that names the Openfire stack as where a fix or a
  test must pass MUST keep asking for Openfire only, and say that Prosody is checked when
  the results are produced (R14), not before a merge (Q4). Such documents include [README.md](../README.md#the-loop),
  [architecture.md](../architecture.md), the package's `CLAUDE.md` and the `/xmpp-plan`
  skill. Intents and plans are left as written, since they change in status only
  ([README.md](../README.md#the-artifacts)). [operations.md](../operations.md) MUST document `--peer`, the Prosody stack as it
  documents the Openfire one, and `yarn test:e2e:results`.
  [README.md](../README.md#what-must-move-together) and the package's `CLAUDE.md`, which
  say the matrix is never edited on its own, MUST name adding the Interop section with the
  first results files as the exception (R16, Q19).

**Bifrost deprecation**

- **R19** The Matrix-bridge XMPP integration MUST keep working: the `Federation_XMPP_*`
  settings, the bridge connection and the `/xmpp-join` command behave as before this spec.
- **R20** [operations.md](../operations.md), [architecture.md](../architecture.md),
  [docs/features/xmpp-server.md](../../../../../docs/features/xmpp-server.md) and the
  Jabber Component Protocol note in [compliance.md](../compliance.md) MUST present native
  federation as Rocket.Chat's XMPP offering and the bridge as deprecated, to be removed in
  Rocket.Chat 10.0.
- **R21** Administrators who use the bridge MUST be given a migration note that says the
  bridge is deprecated, that it keeps working until it is removed, that it is removed in
  Rocket.Chat 10.0, and that native federation replaces it. The note MUST appear in three
  places: as the alert of the `Federation_XMPP_Bridge_URL` setting in the admin UI, in the
  release notes of the release that deprecates the bridge, and as a warning in the server
  log each time Rocket.Chat configures the Matrix federation service with
  `Federation_XMPP_Enabled` on: when the server starts and again each time one of the
  settings that service is configured from changes, which the `XMPP_Server_*` ones are not
  (Q6). That service is configured only while the license has the
  `federation` module and `Federation_Service_Enabled` is on, so a server without either
  logs no warning, whatever `Federation_XMPP_Enabled` holds (Q12).

## Design

Decided in the plan.

## Out of scope

- Removing the Bifrost path. It happens in Rocket.Chat 10.0, as its own work.
- The alert on `XMPP_Server_Enabled` that calls native federation an experimental alpha
  feature. It stays as it is until the whole native XMPP server project is complete, and
  changes then.
- The rooms and users the bridge created. Native federation does not take them over,
  nothing migrates them, and the migration note does not mention them.
- Proprietary servers: Isode M-Link, MindLink and JChat, which cannot be freely obtained to
  test against. JChat is checked later through a partner.
- Any other peer, such as ejabberd, and any version of Openfire or Prosody but the one the
  compose setup names and the latest (R7). The list grows when needed, such as when a
  customer runs a specific version. Prosody 0.12 is out of support since June 2026 and is
  not tested.
- Keeping the version the compose setup names current. A person changes it in a pull
  request and nothing requires it, so CI can run against an older peer than the results
  files record (Q10).
- Prosody in CI: it would add too much CI time, so it is proven by running the stack by hand.
- Making the CI run a required check.
- Notifying anyone of a failed CI run. It is a failed check and nothing more, so a failure
  on the merge queue, on `develop` or on a release is seen only by someone who opens that
  run.
- Peers with anything set beyond what R6 lists, such as a peer that runs a domain allow
  list or refuses unverified certificates.
- SRV resolution against a real peer. The stack has no SRV records (R4), so the SRV
  requirements of [s2s-connectivity](s2s-connectivity.md) are proven by unit and
  integration tests only.
- Results from runs against servers the suite did not set up.
- Keeping the results files current. Nothing requires producing them again, before a
  release or at any other time, so a file can be older than the code; the commit and the
  peer version it records (R13) say what it stands for (Q7).
- Producing the first results files. This spec says which files are produced and what they
  hold; they are created after it is implemented, in their own pull request (Q1).
- An automated check that every requirement is named by a test. That rule is the project's,
  held by review and by each plan's Proof table; the results command lists the tests that
  ran and does not compare them with the specs.
- Tests that name this spec's own requirements. They describe tooling, CI and documents,
  not product behaviour, so each is checked as the plan's Proof table says.
- Skipping a defect's test against one peer only. A defect stays one `it.skip` test, as
  [README.md](../README.md#the-loop) describes it, so a requirement that fails against one
  peer shows as `skipped` in both results files and is not run by CI until it is fixed.
- Skipping any other test against one peer only. No test looks at which peer it runs
  against to skip itself, so one that a peer cannot satisfy, with no defect of Rocket.Chat
  involved, shows as `failed` in that peer's results file until the test or Rocket.Chat
  changes (Q15).
- Capacity and load figures: [scale-and-availability](../intents/scale-and-availability.md).

## Known defects

None; not implemented.

## Open questions

- **Q1** ~~Does a test that fails against Prosody keep Openfire's results file from being
  written, and is this spec implemented only once the results files exist?~~ No to both: a
  failed test is recorded as `failed` and blocks nothing, see R13; the files are created
  after the spec is implemented, see Out of scope and R16.
- **Q2** ~~Which commits may a results file record? R14 only asks for a clean working tree,
  so a run on a pull request's branch records a commit that a squash merge removes.~~ A
  commit of `develop` or a tagged commit: see R14 and Q16.
- **Q3** ~~Which version is the Prosody peer pinned to, when `prosodyim/prosody` publishes
  one tag per branch and none per release?~~ None: each peer is the latest stable version
  and the results file records the exact one, see R7 and R13. ~~What is R6's "default
  configuration" of Prosody measured against?~~ Nothing: R6 no longer speaks of a default
  configuration, only of what is set for the suite to run.
- **Q4** ~~Against which peers must a test pass before a defect counts as fixed or a pull
  request is merged?~~ Openfire only; Prosody is checked when the results are produced:
  see R18.
- **Q5** ~~Does a failed run block anything on a merge queue run or a published release,
  such as publishing the release's build?~~ Nothing, on any event: see R11.
- **Q6** ~~For R21: is the warning also logged when `Federation_XMPP_Enabled` is turned on
  while the server runs, and which setting carries the alert?~~ Logged at start and on
  every change, and the alert is on `Federation_XMPP_Bridge_URL`: see R21. For the plan:
  the warning is logged from the settings watch that already configures the bridge, which
  also fires when the process starts.
- **Q7** ~~Where is R17 written for the person who releases? As it stands nothing outside a
  person's memory can show it holds.~~ Nowhere: R17 is removed, see Out of scope.
- **Q8** ~~What does `--peer` given twice for the same peer do, and when one of several
  peers does not come up, does the suite run against the others?~~ The peer runs once, see
  R1; the suite runs against no peer, the simpler of the two for the stack script, see R3.
- **Q9** ~~With failures recorded (R13), what is the exit status of `yarn test:e2e:results`
  when a test failed?~~ Zero, since the results were recorded: see R14. `yarn
  test:e2e:stack` stays non-zero on a failed test (R3). When the stack does not come up
  nothing ran (R3), so the command writes nothing and exits with a non-zero status.
- **Q10** ~~For R7: when is "the latest stable version" decided, by a tag that moves or by
  a version a person bumps?~~ Both, by command: the compose setup names a version, which CI
  and `yarn test:e2e:stack` run, and `yarn test:e2e:results` runs the latest stable ones,
  see R7, R14 and Out of scope. For the plan: `prosodyim/prosody` has one tag per branch
  and none per release, so how the compose setup names an exact Prosody version, such as by
  digest, and how the results command finds the latest stable version of each server.
- **Q11** ~~For R13: does a row say which spec its test belongs to? A test of its own spec
  is named `(R1)`, without the slug, so the name alone does not say which spec's `R1` it
  proves.~~ Rows are grouped under the test file they come from, in the order the reporter
  gives them: see R13.
- **Q12** ~~For R21: is the warning logged when `Federation_XMPP_Enabled` is on but the
  bridge is not running, because `Federation_Service_Enabled` is off or the license lacks
  the `federation` module?~~ No: see R21. For the plan: the warning is logged where the
  code reads `Federation_XMPP_Enabled` to configure the bridge, which runs only when the
  service is enabled.
- **Q13** ~~For R14: what does `yarn test:e2e:results` write when the stack came up but a
  run ended without the reporter's full output, such as the test runner crashing or the
  person interrupting it?~~ Nothing, for any peer, and the status is non-zero: see R14.
- **Q14** ~~For R14: does an untracked file that is not ignored stop the command, as an
  uncommitted change to a tracked file does?~~ Yes: see R14.
- **Q15** ~~May an end-to-end test skip itself against one peer when that peer cannot
  produce what the test needs and no defect of Rocket.Chat is involved, such as a feature
  Prosody does not have?~~ No, the test fails against that peer: see Out of scope.
- **Q16** ~~For R14: which ref says that `HEAD` is "a commit of `develop`", and what counts
  as a release tag?~~ Any commit reachable from `origin/develop` as last fetched, or the
  commit any tag points at: see R14.
- **Q17** ~~For R14: does a results file that is untracked stop the command? R14 exempts
  "the ones the command writes" for a tracked file with uncommitted changes, and not for an
  untracked file.~~ No, the files the command writes never stop it, tracked or not: see
  R14.
- **Q18** ~~For R13: is a row's name the test's own title, or that title after the titles
  of the `describe` blocks around it?~~ The `describe` titles from the outermost in, then
  the test's title: see R13.
- **Q19** ~~For R16: the pull request with the first results files adds the Interop section
  to [compliance.md](../compliance.md) with no spec or intent change, while
  [README.md](../README.md#what-must-move-together) and the package's `CLAUDE.md` say the
  matrix is never edited on its own. Does that rule get an exception?~~ Yes, written into
  both: see R16 and R18.

## References

- [intents/interop-certification.md](../intents/interop-certification.md)
- [operations.md](../operations.md#running-the-end-to-end-suite)
- [README.md](../README.md#the-loop)
- [architecture.md](../architecture.md)
- [compliance.md](../compliance.md)
- [intents/scale-and-availability.md](../intents/scale-and-availability.md)
