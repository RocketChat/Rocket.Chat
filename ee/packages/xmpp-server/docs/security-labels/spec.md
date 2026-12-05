---
status: draft
standards: [XEP-0258, ADatP-4774, ADatP-4778.2]
adrs: [SL-0001, SL-0002, SL-0003, SL-0004]
code: [ee/packages/security-labels/src/codec/, src/xml/securityLabel.ts, src/iq/disco.ts, src/service/XMPPServerService.ts]
tests: [ee/packages/security-labels/src/codec/securityLabelElement.spec.ts, src/xml/securityLabel.spec.ts, src/service/peerClearances.spec.ts]
---

# Spec: Security labels over federation

## Summary

A message with a confidentiality label keeps that label when it crosses an XMPP server-to-server
link, in direct messages, in rooms hosted here and in rooms hosted elsewhere. Each peer server has
a clearance. A labelled stanza is accepted from a server only if that server's clearance and the
room's clearance cover the label, and it is sent to a server only if that server's clearance
covers it. Local readers are then checked against their own clearance, as for any labelled
message in Rocket.Chat. A peer that sends no labels, or has no clearance, exchanges only
unlabelled messages, and only while labels are not required.

## Motivation

FMN Spiral 6 requires a confidentiality label on every message (SREQ-59, SREQ-1234), bound as
ADatP-4778.2 chapter 4 describes, shown to the reader (SREQ-377), and a room subject marked with
the room's highest classification (SREQ-60). The intent is [intent.md](intent.md). Enforcement
follows the Isode order: peer entry check, then the room's clearance, then each local reader.

## Behaviour

Terms: *labels on* means a security policy is active and *Security labels* is on. *Peer clearance*
is the clearance an administrator recorded for a remote domain. *Covers* means the decision point
permits the label for that clearance.

### Carriage

- **R1** With labels on, an outbound `message` stanza for a labelled Rocket.Chat message MUST carry
  one XEP-0258 `<securitylabel xmlns='urn:xmpp:sec-label:0'>` whose `<label>` holds the
  ADatP-4774 label of the message, and SHOULD carry `<displaymarking>` with the label's marking
  in the policy's default language, with its foreground and background colours when the SPIF
  defines them.
- **R2** An inbound `message` stanza's `<securitylabel>` MUST be parsed into a label of the active
  policy before anything else is done with it. A label that does not parse, names another
  policy, or uses a classification or category the policy does not define, MUST be refused as in
  R9 with `not-acceptable`; so MUST a stanza carrying more than one `<securitylabel>`.
- **R3** A stored inbound message MUST keep the parsed label; its access requirement is computed
  from the label as for a message sent here. The display marking a peer sent is never stored:
  the marking shown is the one the local policy gives.
- **R4** With labels off, an inbound `<securitylabel>` MUST be ignored and the message handled as
  before this spec; no outbound stanza carries a label.

### Peer clearances

- **R5** A domain with no recorded clearance MUST be treated as cleared for nothing: no labelled
  message is accepted from it or sent to it.
- **R6** A peer clearance MUST be read from the database at start and after every change, on every
  instance of the service (ADR 0012), and every change MUST be written to the audit log.

### Inbound checks (E1, E2)

- **R7** An inbound labelled message MUST be accepted only if the sending domain's clearance covers
  the label (E1) and, for a room, the room's clearance covers it (E2), in that order.
- **R8** With labels on and *Label required on every message* on, an inbound message without a
  label MUST be refused as in R9. With it off, the message MUST take the room's default label, or
  the workspace default, before R7 applies; with neither it is stored unlabelled.
- **R9** A refused inbound message MUST be answered with a `message` stanza of type `error` to the
  sender, condition `policy-violation` unless another requirement names one, and MUST leave
  nothing behind: nothing stored, nothing reflected to other occupants, no notification. The
  refusal MUST be written to the audit log with its reason (`peer-not-cleared`,
  `room-not-cleared`, `no-label`, `invalid-label`).

### Outbound checks (E1)

- **R10** A labelled message MUST be sent only to domains whose clearance covers its label. A
  domain it is withheld from receives nothing about it, and the withholding is not an error to
  the local sender.
- **R11** A direct message whose label the recipient's domain is not cleared for MUST be refused
  to the local sender before it is stored, with the same reason the composer shows for a label the
  sender may not use.

### Rooms hosted here

- **R12** A message from a remote occupant MUST pass R7–R9 before the room reflects it to any
  occupant, local or remote. Messages from one room MUST be reflected in the order they arrived;
  a decision that does not come within ten seconds MUST be treated as a refusal.
- **R13** A reflected labelled message MUST reach only the remote occupants whose domain is cleared
  for it (R10); local members are filtered by their own clearance.
- **R14** A remote occupant MUST be admitted only if their domain's clearance satisfies the room's
  attributes; their own server checks each of its users (ADR SL-0003).
- **R15** The room subject MUST be sent with a label whose classification is the highest the room
  accepts, only to domains cleared for it, and the topic MUST show that marking.

### Rooms hosted elsewhere

- **R16** A local member's labelled message to a remote room MUST pass the sender's own clearance
  and R10 for the hosting domain before it is sent.
- **R17** A message received from a remote room, including history it replays, MUST pass R7 against
  the hosting domain; the room check uses the local mirror room's clearance.

### Corrections

- **R18** An outbound correction (XEP-0308) MUST carry the label of the message it replaces. An
  inbound correction whose label differs from the replaced message's MUST be refused as in R9 with
  `not-acceptable`.

### Discovery

- **R19** With labels on, the server, the MUC service and each hosted room MUST advertise the feature
  `urn:xmpp:sec-label:0` in disco#info, and a hosted room MUST answer a catalog request
  (`urn:xmpp:sec-label:catalog:2`) with the labels the asking domain may use there.

### Failure

- **R20** If the policy is not loaded, the decision point gives no answer, or the ABAC service does
  not answer, every labelled stanza MUST be refused (inbound) or withheld (outbound).

## Design

Decided in the plan (DEVELOPMENT-PLAN.md, phase 5). In short: the protocol core parses and builds
`<securitylabel>` as an opaque element and asks the integration layer through delegates
(`authorizeInboundMessage`, `authorizeOutboundDomains`, an extended `authorizeMucJoin`); the
integration layer decides through the ABAC service (ADR SL-0001, SL-0002). Peer clearances live in
the integration layer's own collection (ADR SL-0004).

The sending domain of an inbound stanza is the domain of its `from`: the inbound stream accepts
only stanzas from a domain it authenticated and rewrites `from` to that domain's one spelling, so
no separate session metadata reaches the handlers. For a hosted room that is the remote occupant's
real JID; for a remote room, the room's own domain.

The core carries labels without reading them (WI-5.3): `parseSecurityLabel` hands the element, and
every `<securitylabel>` of the stanza, to the events; the outbound builders send a copy of the
element they are given; disco#info adds `urn:xmpp:sec-label:0` while the integration layer says
labels are on (`securityLabelsAdvertised`). Enforcement comes with the delegates (WI-5.5).

A peer clearance is a list of attributes of the active policy, read as a clearance the same way a
user's attributes are (WI-5.4). It is kept in `xmpp_peer_clearances`, one record per normalized
domain, and set through `GET abac/xmpp/peers` and `PUT`/`DELETE abac/xmpp/peers/:domain/clearance`
by whoever manages the security policy; each change is audited as
`abac.xmpp.peer.clearance.changed` and broadcast as `abac.xmppPeerClearancesChanged`, on which
every instance of the service reloads them. The admin screen for it is not built yet.

The label codec lives in the engine package (`@rocket.chat/security-labels`, `src/codec/`), not in
the protocol core: it needs the SPIF to turn names into identifiers. It reads and writes strings,
so the core keeps its own XML library. Its provisional layout, until G3 (Q1, Q5): `<label>` holds
one `ConfidentialityLabel` in `urn:nato:stanag:4774:confidentialitymetadatalabel:1:0`
(`originatorConfidentialityLabel` is accepted too); `PolicyIdentifier` carries the policy name with
`URI="urn:oid:<policy id>"`; `Classification` the classification name; one `Category` per tag,
with `TagName`, `Type` (`RESTRICTIVE`, `PERMISSIVE`, `INFORMATIVE`), `URI="urn:oid:<tag set id>"`
and a `GenericValue` per category name. The binding is pluggable; only the unsigned binder exists.

## Out of scope

- Signed bindings (ADatP-4778.2 XML-DSig): the binder is pluggable and unsigned first, until the
  standard text is available (G3).
- Labels on IQ payloads other than the catalog (SREQ-1234 for PubSub items comes with phase 6).
- Translation between two SPIFs, and equivalent policies (`<equivalentlabel>`): a label under
  another policy is refused.
- Labels in Matrix federation.
- Client-to-server: this package serves only server-to-server links.

## Known defects

None yet: the label codec and the core's carriage are implemented (WI-5.2, WI-5.3); enforcement is
not, so with labels on a labelled stanza still passes unchecked until WI-5.5 lands.

## Open questions

- **Q1** Is the ADatP-4778.2 binding signed, and what is the exact element layout inside
  `<label>`? Needs the standard text (G3). Until then R1 and R2 are provisional.
- **Q2** `policy-violation` (R9) is an agent's choice: RFC 6120 defines it for a violated local
  service policy, which a refusal by clearance is. `forbidden` would also fit; confirm with the
  interop peer's behaviour.
- **Q3** Does FMN need the catalog request (R19) over server-to-server links, or only from
  clients?
- **Q4** Is ten seconds (R12) the right bound for holding a room's messages while a decision is
  made?
- **Q5** The codec's element layout above is an agent's choice from public examples, not from
  the standard: whether `GenericValue` holds the category name or its `lacv` (the codec writes
  the name and reads either), and whether XMPP carries `ConfidentialityLabel` or
  `originatorConfidentialityLabel`. Settle with G3 and the interop peer.

## References

- XEP-0258 Security Labels in XMPP, sections 3 (security label), 4 (catalog), 5 (disco).
- ADatP-4774 (STANAG 4774) confidentiality label syntax; ADatP-4778.2 chapter 4 (XMPP binding).
- RFC 6120 section 8.3.3 (stanza error conditions).
- XEP-0308 Last Message Correction.
- Native specs this departs from, unchanged: [hosted-muc R18](../specs/hosted-muc.md),
  [remote-muc R13](../specs/remote-muc.md), [message-corrections Q4](../specs/message-corrections.md).
- ADRs: [SL-0001](adr/SL-0001-labels-are-opaque-to-the-protocol-core.md),
  [SL-0002](adr/SL-0002-a-hosted-room-asks-before-reflecting.md),
  [SL-0003](adr/SL-0003-remote-occupants-are-authorized-by-their-servers-clearance.md),
  [SL-0004](adr/SL-0004-peer-clearances-live-in-the-integration-layer.md).
