# Interop: security labels over federation

**Status: not run.** Every requirement in [spec.md](spec.md) has unit tests
([compliance.md](compliance.md)), but no labelled stanza has yet crossed a real server-to-server
link. As of 2026-12-04 the stack below could not be started on the machine the work was done on:
Docker was not running and there was no licence with the ABAC and federation modules. Record each
run in the table at the end, with the date and the commit.

## Peers

1. **Rocket.Chat ⇄ Rocket.Chat.** Both servers run this branch with the same SPIF. This proves that
   what one side writes the other side reads (R1, R2), but not conformance, because both sides share
   the codec.
2. **Rocket.Chat ⇄ Openfire** (G6). Openfire 5.1 is already in the package's test stack
   ([operations](../operations.md#the-openfire-stack)). Whether Openfire carries or checks
   XEP-0258 labels needs checking first. If it only passes them through, it tests carriage and
   errors, not clearance decisions. A web search on 2026-12-05 found no Openfire plugin or
   documentation for XEP-0258. Before the first run, check its disco#info for
   `urn:xmpp:sec-label:0`; without it, Openfire is the no-label peer: scenarios that send it a
   labelled stanza prove the withholding, not its reading.
3. **Rocket.Chat ⇄ Prosody with `mod_seclabels`.** The module exists in prosody-modules
   (https://modules.prosody.im/mod_seclabels.html). It is marked alpha, and it serves a label
   catalog and carries labels without enforcing any policy. It can prove that a third-party server
   reads our catalog (R19) and that labels survive a round trip through another codebase, which a
   second Rocket.Chat cannot. It decides nothing, so clearance scenarios still need Rocket.Chat on
   both ends. Isode M-Link remains the only known label-enforcing peer, if access ever comes.

## Setup

```sh
echo 'ENTERPRISE_LICENSE=<licence with the abac and federation modules>' > ee/packages/xmpp-server/.env
yarn workspace @rocket.chat/xmpp-server test:e2e:stack --no-test
```

On the Rocket.Chat side:

- Turn ABAC on and activate the same SPIF. The public NATO SPIF can be used for testing but is never
  committed.
- Turn *Security labels* on.
- Give the peer's domain a clearance with `PUT abac/xmpp/peers/:domain/clearance`.
- Give the test users clearances.
- Create a private room with a classification attribute and labels on.

For a Rocket.Chat ⇄ Rocket.Chat run, start a second Rocket.Chat with its own domain and set up the
same things on it, the other way round.

## Scenarios

| # | Scenario | Expected | Requirements |
| --- | --- | --- | --- |
| 1 | Disco#info on the server, the MUC service and the room | `urn:xmpp:sec-label:0` and `urn:xmpp:sec-label:catalog:2` listed | R19 |
| 2 | Catalog request to the room from the peer | items limited by the peer's and the room's clearance, the default marked | R19 |
| 3 | Labelled direct message, peer cleared | delivered with the same label and marking | R1, R2, R3, R7 |
| 4 | Labelled direct message above the peer's clearance, from Rocket.Chat | refused in the composer and never sent | R11 |
| 5 | Labelled direct message above our clearance for the peer, from the peer | `policy-violation` error back, nothing stored | R7, R9 |
| 6 | Unlabelled message while labels are required | `policy-violation`, or the default label when one is set | R8 |
| 7 | Hosted room, two peers with different clearances | each peer receives only what its clearance covers | R10, R13 |
| 8 | Hosted room, a peer joins with a clearance below the room's attributes | join refused | R14 |
| 9 | Hosted room subject | labelled with the room's highest classification, sent only to cleared peers | R15 |
| 10 | Remote room hosted by the peer, labelled message both ways | sender's clearance and the hosting domain checked; refusals dropped without an error | R16, R17, Q6 |
| 11 | Correction (XEP-0308) with a different label | `not-acceptable` | R18 |
| 12 | Clearance removed while a room is active | the next labelled stanza to that peer is withheld | R5, R6, R10 |
| 13 | ABAC service stopped | every labelled stanza refused or withheld | R20 |

## Runs

| Date | Peers | Commit | Result | Notes |
| --- | --- | --- | --- | --- |
| — | — | — | not run | needs Docker and a licence with the ABAC and federation modules |
