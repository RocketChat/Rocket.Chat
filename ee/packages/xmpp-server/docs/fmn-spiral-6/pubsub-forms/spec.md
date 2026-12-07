---
status: planned
standards: [XEP-0060, XEP-0346, XEP-0004, XEP-0030, XEP-0059, XEP-0068, XEP-0082, XEP-0122, XEP-0131, XEP-0141]
code: []
tests: []
---

# Spec: Forms over pub-sub

## Summary

Rocket.Chat hosts a pub-sub service, `pubsub.<domain>`, that carries XEP-0346 forms and nothing
else. An administrator publishes a mission's form templates, each tied to a Rocket.Chat room. Users
on other servers discover a form, fetch its template and publish a completed form; Rocket.Chat
users fill in the same form from the room. Every completed form arrives in the form's room as a
labelled message that shows its fields.

## Motivation

FMN Spiral 6 PRF-175 (Publish-Subscribe) and PRF-118 (Data Forms) are mandatory, and SREQ-260 and
261 ask for structured data exchange through discoverable forms. The [intent](intent.md) weighs the
options; the PM chose option A on 2026-12-07 (DEVELOPMENT-PLAN.md D6–D9).

## Behaviour

**The service**

- **R1** While forms are on, `pubsub.<domain>` MUST answer as a pub-sub service: identity
  `pubsub/service`, and the features of XEP-0060 it supports (`http://jabber.org/protocol/pubsub`
  with `#retrieve-items`, `#publish`, `#subscribe`, `#retrieve-subscriptions`, `#get-pending` not
  included) and XEP-0346. The server's `disco#items` MUST list it. While forms are off, it is not
  listed and every request to it is answered `service-unavailable`.
- **R2** Each form is two nodes, as XEP-0346 section 4 describes: a template node
  (`fdp/template/<form>`) whose single item is the XEP-0004 form, and a submitted node
  (`fdp/submitted/<form>`) that receives completed forms. `disco#items` on the service MUST list
  the template nodes of every published form a requester's domain may see (R10).
- **R3** Remote entities MUST NOT create, configure, purge or delete nodes, and MUST NOT publish to
  template nodes: such requests are answered `forbidden`. Only administrators manage forms, from
  Rocket.Chat (R11).
- **R4** A remote entity MUST be able to retrieve a template item, retrieve the items of a submitted
  node it is allowed to read (XEP-0059 paging), subscribe to and unsubscribe from a submitted node,
  and publish one completed form to a submitted node.

**Completed forms**

- **R5** A published completed form MUST be a XEP-0004 `submit` form whose `FORM_TYPE` matches the
  template's, whose required fields are present, and whose values validate against the template's
  XEP-0122 rules; otherwise it is refused with `bad-request` (`invalid-payload`) and nothing is
  stored. A field of a file type is refused (SREQ-67).
- **R6** A completed form MUST carry a security label while labels are on (XEP-0258 or STANAG 4778
  form, security-labels R22) and is decided like a message to the form's room: the sender's domain
  must be cleared for it (security-labels R7) and the room must accept it. A form without a label
  takes the room default, or is refused while labels are required (R8 there). A refusal is
  answered with the stanza error security-labels R9 gives, and nothing is stored.
- **R7** An accepted completed form MUST be stored as a message in the form's room, authored by the
  submitter's user record (addressing), carrying its label, and rendered as the form's title and
  its fields as label-value pairs. It is also the submitted node's item, so R4 and R8 read it back.
- **R8** Each subscriber to a submitted node MUST be notified of every new item (XEP-0060 section
  7.1.2) whose label its domain is cleared for; an item above that clearance is never sent
  (security-labels R10). Items retrieved under R4 are filtered the same way (SREQ-1234 for pub-sub
  items, WI-6.2).
- **R9** A Rocket.Chat user who may post in a form's room MUST be able to fill in the form there
  and submit it with a label, under the same rules as R5 and R6; it is stored as R7 says and
  notified as R8 says.

**Access and administration**

- **R10** A requester's domain sees and uses a form only when federation allows the domain and,
  while labels are on, its peer clearance satisfies the form room's attributes (security-labels
  R14).
- **R11** An administrator with the `manage-xmpp-forms` permission MUST be able to publish a form
  (title, description, the room it lands in, and its fields: text, multi-line text, list, multi
  list, boolean, date-time, number, with labels, required flags and XEP-0122 validation), edit it
  (a new template item; earlier submissions keep the fields they were sent with), and retract it
  (its nodes go away; its room and messages stay).
- **R12** A form set ships as a SITREP-style test form an administrator can import in one action,
  for testing and as an example; no form is published until an administrator does so.

**Screens**

- **R13** Administration MUST offer an XMPP Forms page (list, create, edit, retract, import the test
  form), the room MUST offer "Fill in a form" in its kebab menu, which opens the form in a modal,
  and a completed form MUST render in the room as a message block with the form's title and its
  fields. Claude designs these from Rocket.Chat's existing patterns: the admin pages' list and
  edit-panel pattern, the modal pattern of the create-room modal, and message attachments' field
  layout.

## Design

The protocol core gains a pub-sub component beside the MUC one, routed for `pubsub.<domain>`, with
its IQ handlers registered through the IQ registry (WI-6.1). It holds no state: forms, nodes and
items live in Rocket.Chat's database (ADR 0012), read and written by the service through model
methods. Labels follow security-labels R22: an item's label is carried in both forms.

## Out of scope

- Generic pub-sub (option B): nodes for other payloads, node creation by remote entities, PEP.
- Consumer side (option C): filling in forms hosted on other servers.
- XEP-0141 layout beyond field order; XEP-0221 media in forms.

## Known defects

None.

## Open questions

None.
