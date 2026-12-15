---
status: implemented
standards: [XEP-0258, ADatP-4774, ADatP-4778.2]
adrs: [SL-0001, SL-0002, SL-0003, SL-0004]
code: [ee/packages/security-labels/src/codec/, ee/packages/abac/src/index.ts, src/xml/securityLabel.ts, src/iq/disco.ts, src/iq/catalog.ts, src/router/StanzaRouter.ts, src/muc/MucRoom.ts, src/service/XMPPServerService.ts]
tests: [ee/packages/security-labels/src/codec/securityLabelElement.spec.ts, ee/packages/abac/src/security-labels.spec.ts, src/xml/securityLabel.spec.ts, src/iq/catalog.spec.ts, src/iq/disco.spec.ts, src/muc/MucRoom.spec.ts, src/service/peerClearances.spec.ts, src/service/messageLabels.spec.ts]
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
- **R6** A peer clearance MUST be read from the database at each decision that uses it, so a change
  holds for the next message on every instance of the service, whether or not that instance has
  heard of it (ADR 0012), and every change MUST be written to the audit log.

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
- **R21** With labels on, the Rocket.Chat room header MUST show the marking the policy gives the
  room's classification attribute, beside the room name, for every room that has one (SREQ-60).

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

### Wire forms

- **R22** A labelled stanza MUST carry its label twice: as the XEP-0258 `<securitylabel>` of R1 and,
  as a direct child of the stanza, as a STANAG 4778 XMPP binding,
  `<BindingData xmlns="urn:nato:stanag:4778:profile:xmpp:1:0">` holding the same ADatP-4774 label as
  `originatorConfidentialityLabel` in one `MetadataBinding` with `<DataReference URI=""/>` (the whole
  stanza), unsigned. An inbound label MUST be read from either form. Catalog items carry only the
  XEP-0258 form.
- **R23** An inbound stanza MAY carry one label of each form; it MUST be refused as R2 says when it
  carries two of the same form, or when its two forms are not the same label (same policy,
  classification and categories).
- **R24** With labels on, every room federated over XMPP MUST take labels without having them
  turned on one by one: direct messages, rooms hosted here and mirrors of rooms hosted elsewhere.
  A labelled message to or from such a room is decided by R7 and the readers' clearance, never
  refused because the room has no labels on; a room without ABAC attributes sets no ceiling of its
  own. Its Rocket.Chat members get the label picker there, and *Label required on every message*
  applies (PM decision 2026-12-09: an FMN client labels every message, SREQ-59).

## Design

Decided in the plan (DEVELOPMENT-PLAN.md, phase 5). In short: the protocol core parses and builds
`<securitylabel>` as an opaque element and asks the integration layer through delegates
(`authorizeMucMessage`, `authorizeLabelDelivery`, and later an extended `authorizeMucJoin`); the
integration layer decides through the ABAC service (ADR SL-0001, SL-0002). Peer clearances live in
the integration layer's own collection (ADR SL-0004).

The sending domain of an inbound stanza is the domain of its `from`: the inbound stream accepts
only stanzas from a domain it authenticated and rewrites `from` to that domain's one spelling, so
no separate session metadata reaches the handlers. For a hosted room that is the remote occupant's
real JID; for a remote room, the room's own domain.

The core carries labels without reading them (WI-5.3): `parseSecurityLabel` hands the element, and
every `<securitylabel>` of the stanza, to the events; the outbound builders send a copy of the
element they are given; disco#info adds `urn:xmpp:sec-label:0` while the integration layer says
labels are on (`securityLabelsOn`).

Inbound enforcement (WI-5.5). The ABAC service makes every decision about a peer's message
(`authorizeXmppMessage`): the label must parse under the active policy (`invalid-label`, refused
with `not-acceptable`), the peer clearance must cover it (E1, `peer-not-cleared`), then the room's
clearance (E2, `room-not-cleared`); an unlabelled message takes the room's or the workspace default,
or is refused as `no-label` when labels are required. Each refusal is audited as
`abac.xmpp.message.refused`. Every XMPP room and direct message takes labels without being enabled one by one (R24).
When the message is then stored, the same decision runs again inside the send path (`labelMessage`
sees a sender with `xmppFederation`), so a remote user is never checked against a local reader's
clearance, and the label is stored with its access requirement for E3.

- Direct messages: the service decides before storing; a refusal answers the sender with a
  `message` error (R9).
- Rooms hosted here: `MucRoom` reflects one message at a time, in arrival order. It asks
  `authorizeMucMessage` first and treats no answer within `mucDecisionTimeoutMs` (10 s) as a
  refusal; a refused message gets an error to its sender and is neither reflected nor emitted.
  Every labelled stanza it sends, messages and the subject, goes only to remote occupants whose
  domain `authorizeLabelDelivery` permits (`permittedXmppPeers`); a failed or late answer permits
  none. An occupant whose domain is not cleared for the subject's label gets an empty, unlabelled
  subject at join.
- Rooms hosted elsewhere: the service decides against the room's domain and its mirror room, and
  drops a refusal without answering the room (Q6).
- While labels are off, the core strips labels from what it reflects and the service asks for no
  decision. The service holds "labels on" as ABAC enabled, *Security labels* on and an active
  policy, and reloads it when those change.

Outbound (WI-5.6). A local member's labelled message is decided as any labelled message is (the
sender's clearance, then the room's). When it goes to one remote server as a whole, the other end
of a direct message or the server hosting a remote room, that server's clearance must cover the
label too, or the send is refused before anything is stored, with the reason a label the sender may
not use gets (R11, R16). The composer offers, in those rooms, only what the sender and that server
are both cleared for; every XMPP room and direct message takes labels (R24). When the
message leaves, the service writes the label in XEP-0258 form (`encodeXmppLabel`) and checks that
server's clearance again; a label it cannot write, or a server no longer cleared, withholds the
message and logs it (R10, R20). A room hosted here gets the label and filters each server itself
(R13).

Corrections (R18). An edit keeps its label, so an outbound correction carries the label of the
message it replaces. An inbound correction is decided like any message, then compared with the
message it replaces (found by the id the sender gave, under the same author); a different label is
refused as `label-changed` with `not-acceptable`. A correction that replaces nothing stored here is
decided as a new message.

Subject (R15, FMN SREQ-60). A hosted room that takes labels sends its subject with a label of the
highest classification the room accepts (its clearance, or the policy's top classification when
the room has no classification attribute) and no categories. The label is recomputed whenever the
room is registered with the core or changes, and the subject is sent only to cleared domains, like a
message. The label carries its `<displaymarking>`, which is how an XEP-0258 client shows the marking
with the topic. Rocket.Chat's own room header follows the hi-fi design, which shows the room name
and a shield icon but no topic or marking (Q9).

Room attributes on XMPP rooms (R14, ADR SL-0003). While a security policy is active, an XMPP room
accepts ABAC attributes and can turn labels on, at creation and afterwards; Matrix-federated rooms
and discussions stay refused. A remote user's record holds exactly what their server is cleared
for: it is written on every upsert from the service's cache, and rewritten for every user of a
domain when its clearance is set or removed, after which room memberships are re-evaluated. The
existing ABAC checks then evaluate remote members like local ones, and a hosted room admits a
remote occupant only when that record satisfies its attributes. Mirroring the clearance onto the
user records, rather than teaching each query about domains, is an agent's choice (Q7).

Catalog (R19, WI-5.7). With labels on, the server, the MUC service and each hosted room advertise
`urn:xmpp:sec-label:catalog:2` next to `urn:xmpp:sec-label:0`, and answer an `iq` get holding
`<catalog xmlns='urn:xmpp:sec-label:catalog:2'/>`. The core asks the `labelCatalog` delegate with
the room (when the request is addressed to one) and the asking domain, taken from `from`. The ABAC
service builds the items as the composer's catalog is built (`xmppLabelCatalog`): the labels the
asking server's clearance covers and, in a room with a classification attribute, the room's
clearance too; a server without a clearance gets an empty catalog. The room's default label is the
item marked `default='true'`. Each item has a `selector` (the marking) and one `<securitylabel>`, and
the catalog says `restrict='true'`, because nothing outside it is accepted. The reply names no room,
so a private room's name is not disclosed. Labels off, or a request to anything else, gets
`service-unavailable`; an unknown room, or one that does not take labels, `item-not-found`; a
failure, `internal-server-error`.

A peer clearance is a list of attributes of the active policy, read as a clearance the same way a
user's attributes are (WI-5.4). It is kept in `xmpp_peer_clearances`, one record per normalized
domain, and managed through `GET abac/xmpp/peers` (a page at a time, filtered by part of the
domain) and `GET`/`PUT`/`DELETE abac/xmpp/peers/:domain/clearance` by whoever manages the security
policy; each change is audited as
`abac.xmpp.peer.clearance.changed` and broadcast as `abac.xmppPeerClearancesChanged`. The service
keeps no copy: every decision reads the domain's record, because a broadcast sent before the cluster
has discovered a freshly started instance never reaches it, and a cached copy would then stay stale
until the next change. The broadcast only tells the instances to report the FMN profile again. The
*Server clearances* tab of the ABAC admin page lists, adds, edits and removes clearances through
those endpoints; it is offered while security labels are on.

The label codec lives in the engine package (`@rocket.chat/security-labels`, `src/codec/`), not in
the protocol core: it needs the SPIF to turn names into identifiers. It reads and writes strings,
so the core keeps its own XML library. Its provisional layout, until G3 (Q1, Q5): `<label>` holds
one `ConfidentialityLabel` in `urn:nato:stanag:4774:confidentialitymetadatalabel:1:0`
(`originatorConfidentialityLabel` is accepted too); `PolicyIdentifier` carries the policy name with
`URI="urn:oid:<policy id>"`; `Classification` the classification name; one `Category` per tag,
with `TagName`, `Type` (`RESTRICTIVE`, `PERMISSIVE`, `INFORMATIVE`), `URI="urn:oid:<tag set id>"`
and a `GenericValue` per category name; `ReviewDateTime` is an attribute of the label (an element
is still read). The binding inside `<label>` is pluggable; only the unsigned binder exists.

The STANAG 4778 form of R22 follows the one public example of the XMPP profile: Isode's white paper
"XMPP and Security Labels" (January 2026) prints a CWIX 25 message carrying
`BindingData/BindingDataObject/BindingInformation/MetadataBindingContainer/MetadataBinding`, with
`Metadata/originatorConfidentialityLabel` and `<DataReference URI=""/>`, unsigned and without a display
marking, as a direct child of `<message>`; Isode M-Link 19.5 (pre-release for CWIX 26) reads it. The
protocol core writes this form from the XEP-0258 label it is given, by moving its ADatP-4774 label into
the binding, so the two forms cannot differ; the engine package reads both (`decodeMessageSecurityLabel`).

## Out of scope

- Signed bindings (ADatP-4778.2 XML-DSig): the binder is pluggable and unsigned first, until the
  standard text is available (G3).
- Labels on IQ payloads other than the catalog (SREQ-1234 for PubSub items comes with phase 6).
- Translation between two SPIFs, and equivalent policies (`<equivalentlabel>`): a label under
  another policy is refused.
- Labels in Matrix federation.
- Client-to-server: this package serves only server-to-server links.

## Known defects

None. No run against a second server has been made yet; see [interop.md](interop.md).

## Open questions

- **Q1** Is the ADatP-4778.2 binding signed, and what is the exact element layout inside
  `<label>`? Needs the standard text (G3; a web search of 2026-12-07 found no public copy). Until
  then R1, R2 and R22 are provisional; R22 follows the one public example (Design).
- **Q5** Whether `GenericValue` holds the category name or its `lacv` (the codec writes the name and
  reads either) is still an agent's choice; the public example has no category. Settle with G3. Inside
  the STANAG 4778 binding the label is `originatorConfidentialityLabel`, as the example shows.

Decided by the PM on 2026-12-07 (DEVELOPMENT-PLAN.md D17–D22): `policy-violation` for a refused
labelled message (R9, was Q2); the catalog is served to clients and peers alike (R19, was Q3); ten
seconds bounds the hold of R12 (was Q4); a message refused from a room hosted elsewhere is dropped and
audited, with no error into the room (was Q6); an occupant from a third server is evaluated by their
own server's clearance (was Q7); the Rocket.Chat room header shows the marking (R21, was Q9). The
catalog layout (was Q8) was checked against XEP-0258 1.1.1 (2018-11-03), section 4: `catalog` with
`to`, `name`, `desc`, `restrict`; `item` with `selector`, an optional `default`, and an optional
`<securitylabel>`.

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
