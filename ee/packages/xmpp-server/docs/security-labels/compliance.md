# Compliance: security labels over federation

The standards the security labels project implements over XMPP, derived from the frontmatter of
[spec.md](spec.md). The package's own [compliance matrix](../compliance.md) belongs to the native
XMPP project and is not edited by this project; its XEP-0258 row still reads `not-planned`.

| Standard | Title | Status | Owner | Notes |
| --- | --- | --- | --- | --- |
| [XEP-0258](https://xmpp.org/extensions/xep-0258.html) | Security Labels in XMPP | implemented | [spec](spec.md) | message labels, disco feature and room catalog; provisional until the ADatP-4778.2 text is checked |
| ADatP-4774 (STANAG 4774) | Confidentiality Metadata Label Syntax | implemented | [spec](spec.md) | XML syntax only; no BER/ESS, no JSON (ADatP-4774.7) |
| ADatP-4778.2 | Metadata Binding, chapter 4 (XMPP) | implemented | [spec](spec.md) | unsigned binding first; nothing is declared conformant until checked against the text (G3) |

Every status above is provisional until G3 and an interop run: the label layout and the catalog
layout were written without the standard texts (spec Q1, Q5, Q8), and no second server has been
connected yet ([interop.md](interop.md)).

## Requirements and tests

Each requirement of [spec.md](spec.md) and the unit tests that name it, with the number of tests in
each file. All run in CI with `yarn testunit` in their package; none needs a running server.

| Requirement | Summary | Tests |
| --- | --- | --- |
| R1 | With labels on, an outbound `message` stanza for a labelled Rocket.Chat message MUST… | [ee/packages/abac/src/security-labels.spec.ts](../../../../../ee/packages/abac/src/security-labels.spec.ts) (2), [src/muc/MucRoom.spec.ts](../../src/muc/MucRoom.spec.ts) (1), [src/service/messageLabels.spec.ts](../../src/service/messageLabels.spec.ts) (1), [src/xml/securityLabel.spec.ts](../../src/xml/securityLabel.spec.ts) (1) |
| R2 | An inbound `message` stanza's `<securitylabel>` MUST be parsed into a label of the… | [ee/packages/abac/src/security-labels.spec.ts](../../../../../ee/packages/abac/src/security-labels.spec.ts) (1), [src/handlers/parse.spec.ts](../../src/handlers/parse.spec.ts) (1), [src/muc/MucRoom.spec.ts](../../src/muc/MucRoom.spec.ts) (1), [src/xml/securityLabel.spec.ts](../../src/xml/securityLabel.spec.ts) (2) |
| R3 | A stored inbound message MUST keep the parsed label; its access requirement is… | [ee/packages/abac/src/security-labels.spec.ts](../../../../../ee/packages/abac/src/security-labels.spec.ts) (1) |
| R4 | With labels off, an inbound `<securitylabel>` MUST be ignored and the message handled… | [ee/packages/abac/src/security-labels.spec.ts](../../../../../ee/packages/abac/src/security-labels.spec.ts) (2), [src/muc/MucRoom.spec.ts](../../src/muc/MucRoom.spec.ts) (1), [src/service/messageLabels.spec.ts](../../src/service/messageLabels.spec.ts) (3) |
| R5 | A domain with no recorded clearance MUST be treated as cleared for nothing: no… | [ee/packages/abac/src/security-policy.spec.ts](../../../../../ee/packages/abac/src/security-policy.spec.ts) (1), [src/service/peerClearances.spec.ts](../../src/service/peerClearances.spec.ts) (1) |
| R6 | A peer clearance MUST be read from the database at start and after every change, on… | [ee/packages/abac/src/security-policy.spec.ts](../../../../../ee/packages/abac/src/security-policy.spec.ts) (1), [src/service/peerClearances.spec.ts](../../src/service/peerClearances.spec.ts) (1) |
| R7 | An inbound labelled message MUST be accepted only if the sending domain's clearance… | [ee/packages/abac/src/security-labels.spec.ts](../../../../../ee/packages/abac/src/security-labels.spec.ts) (3), [src/service/messageLabels.spec.ts](../../src/service/messageLabels.spec.ts) (2) |
| R8 | With labels on and *Label required on every message* on, an inbound message without a… | [ee/packages/abac/src/security-labels.spec.ts](../../../../../ee/packages/abac/src/security-labels.spec.ts) (1) |
| R9 | A refused inbound message MUST be answered with a `message` stanza of type `error` to… | [ee/packages/abac/src/security-labels.spec.ts](../../../../../ee/packages/abac/src/security-labels.spec.ts) (1), [src/service/messageLabels.spec.ts](../../src/service/messageLabels.spec.ts) (1) |
| R10 | A labelled message MUST be sent only to domains whose clearance covers its label. A… | [ee/packages/abac/src/security-labels.spec.ts](../../../../../ee/packages/abac/src/security-labels.spec.ts) (1), [src/service/messageLabels.spec.ts](../../src/service/messageLabels.spec.ts) (2) |
| R11 | A direct message whose label the recipient's domain is not cleared for MUST be refused… | [ee/packages/abac/src/security-labels.spec.ts](../../../../../ee/packages/abac/src/security-labels.spec.ts) (2) |
| R12 | A message from a remote occupant MUST pass R7–R9 before the room reflects it to any… | [src/muc/MucRoom.spec.ts](../../src/muc/MucRoom.spec.ts) (3), [src/service/messageLabels.spec.ts](../../src/service/messageLabels.spec.ts) (1) |
| R13 | A reflected labelled message MUST reach only the remote occupants whose domain is… | [ee/packages/abac/src/security-labels.spec.ts](../../../../../ee/packages/abac/src/security-labels.spec.ts) (1), [src/muc/MucRoom.spec.ts](../../src/muc/MucRoom.spec.ts) (3), [src/service/messageLabels.spec.ts](../../src/service/messageLabels.spec.ts) (2) |
| R14 | A remote occupant MUST be admitted only if their domain's clearance satisfies the… | [src/service/messageLabels.spec.ts](../../src/service/messageLabels.spec.ts) (1) |
| R15 | The room subject MUST be sent with a label whose classification is the highest the… | [ee/packages/abac/src/security-labels.spec.ts](../../../../../ee/packages/abac/src/security-labels.spec.ts) (1), [src/muc/MucRoom.spec.ts](../../src/muc/MucRoom.spec.ts) (2), [src/service/messageLabels.spec.ts](../../src/service/messageLabels.spec.ts) (1) |
| R16 | A local member's labelled message to a remote room MUST pass the sender's own… | [ee/packages/abac/src/security-labels.spec.ts](../../../../../ee/packages/abac/src/security-labels.spec.ts) (1), [src/muc/RemoteMucSession.spec.ts](../../src/muc/RemoteMucSession.spec.ts) (1), [src/service/messageLabels.spec.ts](../../src/service/messageLabels.spec.ts) (1) |
| R17 | A message received from a remote room, including history it replays, MUST pass R7… | [src/muc/RemoteMucSession.spec.ts](../../src/muc/RemoteMucSession.spec.ts) (1) |
| R18 | An outbound correction (XEP-0308) MUST carry the label of the message it replaces. An… | [ee/packages/abac/src/security-labels.spec.ts](../../../../../ee/packages/abac/src/security-labels.spec.ts) (1), [src/service/messageLabels.spec.ts](../../src/service/messageLabels.spec.ts) (1) |
| R19 | With labels on, the server, the MUC service and each hosted room MUST advertise the… | [ee/packages/abac/src/security-labels.spec.ts](../../../../../ee/packages/abac/src/security-labels.spec.ts) (1), [src/iq/catalog.spec.ts](../../src/iq/catalog.spec.ts) (2), [src/iq/disco.spec.ts](../../src/iq/disco.spec.ts) (1), [src/service/messageLabels.spec.ts](../../src/service/messageLabels.spec.ts) (1) |
| R20 | If the policy is not loaded, the decision point gives no answer, or the ABAC service… | [ee/packages/abac/src/security-labels.spec.ts](../../../../../ee/packages/abac/src/security-labels.spec.ts) (1), [src/service/messageLabels.spec.ts](../../src/service/messageLabels.spec.ts) (1), [src/service/peerClearances.spec.ts](../../src/service/peerClearances.spec.ts) (1) |
