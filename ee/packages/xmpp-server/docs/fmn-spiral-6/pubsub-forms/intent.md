# Intent: Pub-sub and data forms for the FMN profile

Author: Claude, for Milton Rucks. Status: accepted 2026-12-07; the [spec](spec.md) builds it.

This is the use-case note WI-6.7 starts with. Like the other documents in this folder it belongs to
the security labels project and changes nothing in `../../intents`, `../../specs`, `../../adr` or
`../../compliance.md`.

## Problem

FMN Spiral 6 makes two profiles mandatory for a chat service provider that this package does not
offer at all:

- **PRF-175 Publish-Subscribe:** XEP-0060, with XEP-0004, 0030, 0059, 0068, 0082 and 0131.
  The service instructions (section 5.1.2) describe it as XEP-0060 nodes. Entities publish to a
  node and its subscribers are notified. They list feeds, rich presence, geolocation and
  workflows as uses, but name no FMN scenario that needs any of them.
- **PRF-118 Data Forms:** XEP-0346 on top of XEP-0060, with XEP-0004, 0068, 0122 and 0141.
  This one does come with a use (section 5.1.2.1, TIN-127). A form is a pair of pub-sub nodes on
  one service: one holds the empty template, the other receives completed forms. The example given
  is reporting an accident. SREQ-260 asks for the exchange of structured data through such forms,
  and SREQ-261 asks that forms be discoverable.

SREQ-59 also applies: every item-structured IQ and message is labelled. Each published item and
each notification carries the label of its content (WI-6.2).

So the one FMN scenario the text names for pub-sub is form exchange. A mission defines report
formats as forms: an incident report, a SITREP, a MEDEVAC request. Users on any coalition chat
service find a form, fill it in and submit it, and the owner of the form receives the completed
reports, labelled.

## Proposed outcome

Rocket.Chat hosts a pub-sub service at `pubsub.<domain>` that carries XEP-0346 forms and nothing
else (option A below). An administrator publishes the mission's form templates. Users on other
servers discover them through disco#items, fetch a template and publish a completed form. Each
completed form arrives in a Rocket.Chat room chosen for that form, as a labelled message that
shows the filled fields. Rocket.Chat users fill in the same forms from the room. Remote
subscribers to a form's completed-forms node are notified of each submission their domain is
cleared for.

### Options weighed

- **A. Forms only, hosted here (recommended).** A minimal node set: the two nodes of each form,
  created by the administrator. Remote entities may subscribe, fetch items (with RSM paging) and
  publish completed forms. They may not create nodes, so a request to create one is refused. This
  meets SREQ-260 and 261, and gives Rocket.Chat users something they can see and use.
- **B. Generic XEP-0060 service.** Any remote entity creates nodes and publishes any payload, and
  Rocket.Chat users never see it. It meets the letter of PRF-175 at the most protocol cost, and it
  is a store-and-forward service that no Rocket.Chat screen shows.
- **C. Consumer side only.** Rocket.Chat users fill in forms that other servers host, through our
  server acting for them. This is useful when the mission's forms live on another service, but it
  does not make Rocket.Chat a provider, and the profiles ask for one.

A and C can be combined later. A comes first because the profiles ask for a provider.

## Affected users and systems

- Administrators, who publish and retire form templates.
- Rocket.Chat users, who fill in forms and read completed ones in a room.
- Users of coalition chat services, through their servers.
- The protocol core, which needs a pub-sub component next to the MUC one. This touches the
  domain routing that ADR 0012 and the service-discovery spec describe.

## Constraints

- Labels: an item above a peer's clearance is never sent to that peer (security labels R5). A
  completed form takes the label its submitter gives it, which is checked against the destination
  room like any message (security labels R7).
- No file fields: SREQ-67 blocks file transfers, so no form field type carries a file.
- Persistence follows ADR 0012: nodes and items live in Rocket.Chat's database, not in process
  memory.
- The Rocket.Chat side needs screens: a template list for administrators, a form to fill in and a
  completed-form message. None is designed yet, and the UI follows the Figma hi-fi.

## Open questions

Decided by the PM on 2026-12-07 (DEVELOPMENT-PLAN.md D6–D9):

- **Q1** ~~Option A, B or C?~~ Option A: XEP-0346 forms hosted on this server.
- **Q2** ~~Where does a completed form land?~~ In one room per form, chosen by the administrator; the
  room's labels and access rules apply.
- **Q3** ~~Who designs the three screens?~~ Claude designs and implements them to Rocket.Chat
  product standards.
- **Q4** ~~Is there a mission form set?~~ No: a SITREP-style test form stands in.

## References

- FMN Spiral 6 Service Instructions for Text-based Collaboration v6.0.0: sections 5.1.2,
  5.1.2.1, 5.3.4 (PRF-175) and 5.3.5 (PRF-118); SREQ-59, 67, 260, 261.
- XEP-0060 Publish-Subscribe; XEP-0346 Form Discovery and Publishing; XEP-0004 Data Forms;
  XEP-0122 Data Forms Validation; XEP-0141 Data Forms Layout.
