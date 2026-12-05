---
status: implemented
standards: []
code: [src/service/securityEvents.ts, src/service/XMPPServerService.ts, ../../../packages/core-typings/src/ServerAudit/IAuditServerXmppEvent.ts, ../../../apps/meteor/server/lib/dataExport/messageClassification.ts, ../../../apps/meteor/server/lib/dataExport/exportRoomMessagesToFile.ts]
tests: [src/service/securityEvents.spec.ts, ../../../apps/meteor/server/lib/dataExport/messageClassification.test.ts]
---

# Spec: Event logs and room accounting

## Summary

The federation's security events go to Rocket.Chat's audit log: links opened and closed, how each
peer authenticated, peers refused for their certificate, and remote users refused entry to a room.
Administrators see a banner when a peer is refused for its certificate. A room export carries
each message's classification, so with the room's own system messages it gives a full account of
the room.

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

## Design

`recordSecurityEvent` and `PeerRejectionNotifier` (`src/service/securityEvents.ts`) are the only
writers; `XMPPServerService.recordSecurityEvents` subscribes them to the core's events. The events
use the `ServerEvents` audit store, which already holds the ABAC and settings audit events, under
four new `xmpp.*` types in `core-typings`.

The banner goes through the core `Banner` service with a fixed id, so a new refusal replaces the
last one rather than stacking banners. Its text carries an `i18n` key that the client translates,
so the service needs no translations of its own.

The room account is the existing room export (`exportRoomMessagesToFile`). It already lists the
room's name, every message with its time-stamp, and the system messages for users joining,
leaving, being added or removed, and for role and setting changes. This item adds the
classification (`createMessageClassifier`), describing each distinct label once per batch.

## Out of scope

- A screen for the `xmpp.*` audit events. They are in the audit store and its API; the ABAC Logs
  screen shows only `abac.*` events.
- Joins and leaves of remote users in audit events: they are already system messages of the room,
  and so part of its account (R4).
- A retention period for audit events, and forwarding them to a SIEM.
- An export format of its own for accreditation. The accreditation-readiness intent of the native
  project names no format; the room export's JSON and HTML are used as they are.

## Known defects

None.

## Open questions

- **Q1** Should link events be kept for every link, or only refusals and failures, on servers with
  many peers? R1 keeps them all; a link is opened rarely, so the volume is small.
- **Q2** Do accreditors accept the room export as the "full accounting" of SREQ-313, or do they
  expect one document that also holds the room's audit events?

## References

- FMN Spiral 6 Service Instructions for Text-based Collaboration v6.0.0: SREQ-64, 65, 313, 421.
- [Transport security](../transport-security/spec.md) R4; [security labels](../../security-labels/spec.md) R10.
