---
status: implemented
standards: [XEP-0060, XEP-0346, XEP-0004, XEP-0030, XEP-0059, XEP-0068, XEP-0082, XEP-0122, XEP-0131, XEP-0141]
code: [src/pubsub/forms.ts, src/pubsub/template.ts, src/xml/namespaces.ts, src/config.ts, src/router/StanzaRouter.ts, src/stream/InboundSession.ts, src/s2s/S2SManager.ts, src/iq/disco.ts, src/XMPPServer.ts, src/service/pubsubForms.ts, src/service/helpers/formDefinition.ts, src/service/XMPPServerService.ts, src/service/configuration.ts, ../../../packages/core-typings/src/IXmppForm.ts, ../../../packages/core-services/src/types/IXMPPServerService.ts, ../../../packages/model-typings/src/models/IXmppFormsModel.ts, ../../../packages/models/src/models/XmppForms.ts, ../../../packages/models/src/models/Messages.ts, ../../../apps/meteor/ee/server/api/xmpp/forms.ts, ../../../apps/meteor/ee/server/api/xmpp/formSchemas.ts, ../../../apps/meteor/server/settings/federation-service.ts, ../../../apps/meteor/server/lib/authorization/constant/permissions.ts, ../../../apps/meteor/server/meteor-methods/messages/sendMessage.ts, ../../../apps/meteor/client/views/admin/xmppForms, ../../../apps/meteor/client/views/room/modals/FillXmppFormModal, ../../../apps/meteor/client/hooks/roomActions/useXmppFormsRoomAction.tsx]
tests: [src/pubsub/template.spec.ts, src/pubsub/forms.spec.ts, src/service/pubsubForms.spec.ts, src/service/helpers/formDefinition.spec.ts, ../../../packages/models/src/models/XmppForms.spec.ts, ../../../apps/meteor/ee/server/api/xmpp/forms.test.ts, ../../../apps/meteor/client/views/admin/xmppForms, ../../../apps/meteor/client/views/room/modals/FillXmppFormModal, tests/end-to-end/pubsub-forms.spec.ts]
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

**Layers.** `registerFormsService` (`src/pubsub/forms.ts`) answers disco#info, disco#items and the
`pubsub` get and set requests addressed to `pubsub.<domain>`, and asks the `MucDelegates` it was
given (`listForms`, `findForm`, `formItems`, `publishForm`, `subscribeForm`, `unsubscribeForm`,
`formSubscriptions`) for everything Rocket.Chat knows. `src/pubsub/template.ts` builds a template's
XEP-0004 form, its XEP-0122 rules and its XEP-0141 page, and checks a completed form against them
(R5). The router accepts streams for `pubsub.<domain>` always (it is one of `isHostedDomain`'s
domains), drops messages and presences sent to it, and answers its IQs `service-unavailable` while
`XMPP_Server_Forms` is off. `PubSubForms` (`src/service/pubsubForms.ts`) applies Rocket.Chat's rules
and models; `XMPPServerService` exposes it to the core as those delegates and to Meteor as
`saveXmppForm`, `importXmppTestForm`, `retractXmppForm` and `submitXmppForm`, each answering an
`{ ok: false, reason }` refusal instead of throwing.

**Data.** A form is an `xmpp_forms` document: slug (unique), title, description, room, fields,
version (raised by every edit), its subscriptions (full JID, bare JID, subid) and who created and
changed it. A completed form is a message of the form's room with an empty text, one attachment
(the form's title, its fields as label-value pairs) that renders it, and `xmppForm` (form id, slug,
title, version and the submitted fields) from which its item is rebuilt; `sendMessage` drops an
`xmppForm` a client sends. The node name is `<domain>/<slug>`; the FORM_TYPE is
`https://<domain>/xmpp/forms/<slug>`; the template item id is the version; a completed form's item id
is its message id.

**Decisions (R6, R7, R10).** A remote completed form is decided with `Abac.authorizeXmppMessage`, as
a remote message to the room is, then stored with `Message.sendMessageWithValidation` under the
remote user's record, which applies the room's labels again without making the submitter a member.
A form is visible to a domain federation allows; while labels are on, the domain needs a clearance
and, for a room with attributes, the requester must be a user whose server the clearance admits
(`admittedByClearance`), so a bare-domain requester sees none. Retrievals and notifications leave
out items whose label the requester's or subscriber's domain is not cleared for
(`Abac.permittedXmppPeers`), and an item whose label cannot be encoded is withheld.

**REST.** `GET xmpp/forms.list`, `GET xmpp/forms.info`, `POST xmpp/forms.save`,
`POST xmpp/forms.importTestForm` and `POST xmpp/forms.retract` need `manage-xmpp-forms`;
`GET xmpp/forms.forRoom` needs access to the room and answers nothing while forms are off;
`POST xmpp/forms.submit` needs the right to post in the room (`canSendMessageAsync`), at most 10
calls a minute. All are under the `federation` licence. A refusal is a 400 whose `error` is
`error-xmpp-form-<reason>`, or the error a refused label came with.

**Screens (R13).** *Administration › XMPP Forms* lists the forms (title over node, room,
subscribers, version and last change, a kebab with Edit and Retract), opens a contextual bar to
publish or edit one (title, node name, instructions, room, and the fields in order, each with label,
name, type, required, help text and the rules its type takes; list options one per line as
`value = label`), and imports the test form through a modal with a room picker. A channel or private
group with forms offers *Fill in a form* in its kebab: a modal with a form picker when there are
several, the form's instructions, one input per field, and the label picker while the room takes
labels.

## Out of scope

- Generic pub-sub (option B): nodes for other payloads, node creation by remote entities, PEP.
- Consumer side (option C): filling in forms hosted on other servers.
- XEP-0141 layout beyond field order; XEP-0221 media in forms.
- A text copy of a completed form for XMPP clients without XEP-0346: occupants of the form's room
  over XMPP see nothing of it (PM decision 2026-12-10, hand test I5).

## Known defects

None.

## Open questions

Choices made while building that the PM has not confirmed:

1. Node names are `<domain>/<slug>` and the FORM_TYPE is `https://<domain>/xmpp/forms/<slug>`; the
   slug cannot change once published.
2. The template item id is the version; a publisher's own item id is ignored and the message id
   used instead.
3. Limits: 50 fields, 100 options a list, 1024 characters a line, 10 000 a multi-line text, 256 a
   pattern; 500 subscriptions a form (`resource-constraint` past it); 20 items a page, 50 at most.
4. Who may subscribe and read: any user or server of a domain that sees the form (R10); a template
   node cannot be subscribed to; reads follow the notification rule (R8).
5. A remote submitter must be a user JID; a bare-domain publish is `forbidden`. The submitter's
   record authors the message and is not added to the room.
6. Labels are read from `<item>`, else from `<publish>`; a notification carries them at message
   level, a retrieved item inside `<item>`.
7. A form's room is a channel or private group of this workspace, not end-to-end encrypted and not
   the mirror of a remote room.
8. Unknown fields in a completed form are ignored; a field carrying XEP-0221 media is refused.
9. `publish-options`, subscription options, affiliations, retract and purge are not supported.
10. `XMPP_Server_Forms` is off by default and its absence is not reported as an FMN profile
    deviation; the service subdomain is fixed to `pubsub`.
11. Rooms offer their forms, and the REST endpoints submit them, only while forms are on; forms
    can be managed while the XMPP server is on and forms are off.
12. The completed form's attachment shows booleans as "Yes" and "No" in English, and a value of 40
    characters or fewer beside the next one.
