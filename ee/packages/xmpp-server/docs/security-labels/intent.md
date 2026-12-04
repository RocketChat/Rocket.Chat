# Intent: Security labels over XMPP federation

Author: Milton Rucks. Status: accepted.

This intent belongs to the security labels project, which is separate from the native XMPP
server project. It follows the package's document shapes, keeps its documents in this folder,
and does not change the documents in `../intents`, `../specs`, `../adr` or `../compliance.md`.
Where this work departs from a rule stated there, an ADR in this folder says so.

## Problem

FMN Spiral 6 requires a confidentiality label on every message and on every IQ that carries
messages or items (SREQ-59, SREQ-1234), with the label bound as ADatP-4778.2 chapter 4
describes, shown to the user (SREQ-377), and the room subject marked with the room's highest
classification (SREQ-60). The native XMPP server carries none of this: XEP-0258 is listed as
not planned in `../compliance.md`, outbound stanzas are rebuilt from typed fields so any label
element is dropped, and a hosted room reflects a remote occupant's message to the other remote
occupants before Rocket.Chat sees it. Rocket.Chat itself is gaining labels on messages, checked
by the ABAC local PDP; without this work a labelled message either cannot leave the server or
leaves without its label.

## Proposed outcome

- A labelled message keeps its label across federation, in direct messages, rooms hosted here
  and rooms hosted elsewhere, carried as a XEP-0258 `<securitylabel/>` holding an ADatP-4774
  label.
- Each federated server has a clearance. A labelled stanza from a server is accepted only if
  that server's clearance covers the label (entry check) and the room's clearance covers it
  (room check). A refused stanza is answered with an error and leaves nothing behind: nothing
  stored, nothing reflected to other occupants.
- A message goes to another server only if that server's clearance covers its label. Remote
  occupants are admitted to a room by their server's clearance; their server checks each of its
  own users.
- Local readers are checked against their own clearance before anything about a message reaches
  them, as for any labelled message in Rocket.Chat.
- A server without a clearance exchanges no labelled messages. With *Label required on every
  message* on, an unlabelled inbound message is refused; with it off, it takes the room's
  default label.
- The subject of a hosted room carries a label equal to the highest classification the room
  accepts, and is sent only to servers cleared for it.
- A correction keeps the label of the message it replaces; a correction with a different label
  is refused.
- Rooms, the MUC service and the server advertise `urn:xmpp:sec-label:0` in service discovery,
  and a room answers a catalog request (`urn:xmpp:sec-label:catalog:2`) with the labels the
  asking server may use there.
- Every refusal and every change to a server clearance is recorded in the audit log.
- With no active security policy, or with security labels off, federation behaves exactly as
  before.

## Affected users and systems

- Members of labelled rooms and direct messages that include people on other servers.
- Administrators, who set server clearances in ABAC > Security labels.
- Code in this package: inbound parsing (`handlers/parse.ts`, `muc/MucRoom.ts`,
  `muc/RemoteMucSession.ts`), the three outbound builders, `iq/disco.ts`,
  `router/StanzaRouter.ts`, and `service/XMPPServerService.ts`.
- Rocket.Chat: `Message.saveMessageFromFederation`, the XMPP `afterSaveMessage` hook, the ABAC
  service, room attributes on XMPP rooms.
- Remote servers: Openfire is the agreed interop peer; it is not known to implement XEP-0258, so
  it proves behaviour toward a peer without labels. Label-to-label exchange is proven between two
  Rocket.Chat servers.

## Constraints

- XEP-0258; ADatP-4774; ADatP-4778.2 chapter 4. The ADatP-4778.2 text is not yet available,
  so the binding is built from XEP-0258 and public examples, marked provisional, and nothing is
  declared conformant until it is checked against the text.
- ADR 0001: the protocol core imports nothing from `@rocket.chat/*` except `emitter`. Labels
  stay opaque in the core; every decision is made in `src/service/` through the ABAC service.
- ADR 0012: core state is rebuilt from the database; server clearances live in the database.
- ADR 0014: labels stay out of the derived message id.
- ADR 0016: a hosted room's stanza id is the Rocket.Chat message id.
- Labels are labels of the active SPIF only; a label under another policy is refused.
- Fail closed: an unknown server, an unloaded policy or a failed decision refuses the stanza.

## Open questions

- **Q1** Is the ADatP-4778.2 binding signed (XML-DSig with an operator X.509 key), and what is
  the exact element layout inside `<label>`? Needs the standard text.
- **Q2** Which stanza error does a refused labelled stanza get: `not-acceptable`,
  `forbidden`, or `policy-violation`? Decide in the spec, consistent with how
  federation-authorization answers probes.
- **Q3** Does FMN need the catalog request over server-to-server links, or only from clients?
- **Q4** How does a hosted room keep message order while it waits for a decision before
  reflecting a remote occupant's message?
