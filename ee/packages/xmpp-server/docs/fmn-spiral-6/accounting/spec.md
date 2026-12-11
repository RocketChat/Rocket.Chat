---
status: implemented
standards: []
code: [src/service/securityEvents.ts, src/service/XMPPServerService.ts, ../../../packages/core-typings/src/ServerAudit/IAuditServerXmppEvent.ts, ../../../apps/meteor/server/lib/dataExport/messageClassification.ts, ../../../apps/meteor/server/lib/dataExport/exportRoomMessagesToFile.ts, ../../../apps/meteor/server/lib/dataExport/roomAuditEvents.ts, ../../../apps/meteor/server/lib/dataExport/sendFile.ts, ../../../packages/models/src/models/ServerEvents.ts]
tests: [src/service/securityEvents.spec.ts, ../../../apps/meteor/server/lib/dataExport/messageClassification.test.ts, ../../../apps/meteor/server/lib/dataExport/roomAuditEvents.test.ts, ../../../packages/models/src/models/ServerEvents.spec.ts]
---

# Spec: Event logs and room accounting

## Summary

The federation's security events go to Rocket.Chat's audit log: links opened and closed, how each
peer authenticated, peers refused for their certificate, and remote users refused entry to a room.
Administrators see a banner when a peer is refused for its certificate. A room export carries
each message's classification and, after the messages, the room's audit events, so one document
gives a full account of the room.

## Motivation

FMN Spiral 6 asks that chat servers log events (SREQ-64), with user ids, the dates, times and
details of key events, and administrator actions (SREQ-65). It also asks for a full account of each
room: its title, every message with its timestamp and classification, user access and administrator
actions (SREQ-313). The service operator must be notified when a certificate check fails (SREQ-421).
Before this item the XMPP server only counted its events and wrote log lines. Message refusals
under a security policy were already audited (`abac.xmpp.message.refused`, security-labels R10).
This is WI-6.12 in the plan; it has no intent document of its own.

## Behaviour

- **R1** The integration service MUST write an audit event, with the system as its actor, for:
  - each link that authenticates (`xmpp.link.established`: domain, direction, method, TLS);
  - each link that is lost or cannot be opened (`xmpp.link.closed`: domain, direction, `lost` or
    `failed`, the error);
  - each peer refused for its certificate (`xmpp.peer.rejected`: domain, direction, reason);
  - each remote user refused entry to a hosted room (`xmpp.room.join.refused`: room, occupant JID,
    and why: `no-room`, `local-jid`, `banned`, `not-cleared` or `members-only`).

  A failure to write an event MUST be logged and MUST NOT change how the server handles the link
  or the stanza.
- **R2** A peer refused for its certificate MUST raise a banner for administrators that names the
  domain and the reason. It MUST be shown again to administrators who dismissed it. The same
  domain and reason MUST NOT raise it again within an hour.
- **R3** Administrator actions on the federation's security MUST stay audited where they already
  are: peer clearances (`abac.xmpp.peer.clearance.changed`), security policies, room labels and
  the workspace settings (`settings.changed`).
- **R4** An export of a room's messages MUST give each labelled message its classification, as
  the display marking of its label. A label the active policy cannot describe MUST still be given
  as its policy id and classification, so no labelled message leaves the export unmarked. The
  export lists only what the exporting user may read (security-labels phase 4).
- **R5** An export of a room to a file MUST carry, after its messages, one section with the room's
  audit events of the exported period: every audit event that names the room, oldest first, each
  with its time, type, actor and the details the event records. It MUST use the export's own
  format, JSON or HTML, and MUST still give the section when the period has no events. A user
  actor MUST be given by id and username only, without the address and user agent the audit log
  keeps. The section MUST be written only for an exporter who may read the audit trail, as the
  audit API grants it: `can-audit` gives every event of the room, and `abac-management` with
  `view-abac-admin-audit` (the ABAC audit endpoint's permissions) gives its `abac.*` events. For any
  other exporter the export MUST carry no section at all, not even an empty one.

## Design

`recordSecurityEvent` and `PeerRejectionNotifier` (`src/service/securityEvents.ts`) are the only
writers; `XMPPServerService.recordSecurityEvents` subscribes them to the core's events. The events
use the `ServerEvents` audit store, which already holds the ABAC and settings audit events, under
four new `xmpp.*` types in `core-typings`.

Auditors read them on the *XMPP security events* page of the Audit menu, offered while the XMPP
server is on. It calls `GET audit.xmpp`, which needs `can-audit` and the `auditing` licence module
as the other audit endpoints do, filters by event type, peer domain and period, and pages through
`ServerEvents.findPaginatedXmppAuditEventsInPeriod`, newest first. The domain matches part of an
event's `domain`, or of the domain in a refused occupant's JID.

The banner goes through the core `Banner` service with a fixed id, so a new refusal replaces the
last one rather than stacking banners. Its text carries an `i18n` key that the client translates,
so the service needs no translations of its own.

The room account is the existing room export (`exportRoomMessagesToFile`). It already lists the
room's name, every message with its time-stamp, and the system messages for users joining,
leaving, being added or removed, and for role and setting changes. This item adds the
classification (`createMessageClassifier`), describing each distinct label once per batch.

The room's audit events follow the messages in the same file (decision D28, 2026-12-07), so the
account of a room is one document. An event belongs to the room when its `room` (or, for
`abac.action.performed`, its `object`) is the room: today `xmpp.room.join.refused`,
`abac.xmpp.message.refused` and the ABAC events on the room's attributes, labels and access.
`ServerEvents.findAuditEventsByRoomIdInPeriod` reads them, with a sparse index on
`data.value._id`, and `roomAuditEvents.ts` writes the section: one `{"auditEvents": [...]}` line
at the end of a JSON export, and an "Audit events" heading with one paragraph per event in HTML.
The section is written only by the room export (`rooms.export` to a file), not by a user's own
data download. Exporting a room needs `mail-messages` and access to the room; the section also
needs an audit permission, because it names refused remote addresses, peer domains and label
changes that the room's members do not otherwise see. `can-audit` alone gives the `abac.*` events
too, and an exporter holding only the ABAC audit permissions gets the `abac.*` events alone (PM, 2026-12-07,
C27). The licence the audit endpoints require is not checked. Link and peer events name no room, so they stay in the audit store only.

Link events are kept for every peer, not only refusals and failures (decision D27, 2026-12-07): a
link is opened rarely, so the volume is small.

## Out of scope

- Joins and leaves of remote users in audit events: they are already system messages of the room,
  and so part of its account (R4).
- A retention period for audit events, and forwarding them to a SIEM.
- An export format of its own for accreditation. The accreditation-readiness intent of the native
  project names no format; the room export's JSON and HTML are used as they are.

## Known defects

None.

## Open questions

None.

## References

- FMN Spiral 6 Service Instructions for Text-based Collaboration v6.0.0: SREQ-64, 65, 313, 421.
- [Transport security](../transport-security/spec.md) R4; [security labels](../../security-labels/spec.md) R10.
