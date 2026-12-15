# FMN Spiral 6: remaining requirements

The FMN Spiral 6 Service Instructions for Text-based Collaboration (v6.0.0, 6 October 2026) ask a
chat service for more than security labels. This folder holds the requirements left after the
[security labels](../security-labels/spec.md) work, one folder per item with a short intent and
spec, in this package's document shapes. Like the labels documents, it belongs to the security
labels project, not the native XMPP project, and does not change `../intents`, `../specs`, `../adr`
or `../compliance.md`.

Before writing anything, each item is checked against develop: if the native XMPP project has
already shipped it, the item only gets tests and a line here. As of 2026-12-04, develop had no
change to this package since the security labels branch started.

## Items

| WI | Requirement | Spiral 6 refs | Status |
| --- | --- | --- | --- |
| 6.1 | IQ handler registry and outbound IQ correlation | enables 6.4 to 6.8 | done, see [IQ handling](#iq-handling) |
| 6.2 | Labels on item-carrying IQ stanzas | SREQ-1234 | archive items done with 6.4 ([history R7](history/spec.md)); pub-sub items done with 6.7 ([forms R8](pubsub-forms/spec.md)) |
| 6.3 | Managed rooms: room types and administration | SREQ-133, 134 to 146 (136 semi-anonymous); PRF-2 | done, [spec](managed-rooms/spec.md): room types, passwords, affiliations, roles and voice; kick, voice, ban, member, admin and owner lists, the subject, the configuration form and destroy from XMPP clients, on under the [FMN profile](profile/spec.md); membership requests answered by the owners in a direct message; room moderators make moderators; who sees real JIDs set from the room edit panel; a password on a members-only room and temporary rooms when the owner opts in under the profile |
| 6.4 | History on join and MAM | XEP-0313, 0297, 0203, 0059, 0082; SREQ-383 | done, [spec](history/spec.md): history on join, stanza ids, MAM with RSM paging |
| 6.5 | Logged-room warning | SREQ-150 | done, [spec](logged-room/spec.md) |
| 6.6 | Info handlers | XEP-0012, 0054, 0202, 0115, 0160, 0199 (PRF-3) | done, [spec](info-handlers/spec.md): caps (XEP-0115) as a stream feature of the server domain, which answers the caps node |
| 6.7 | Pub-sub and data forms | PRF-175, PRF-118; SREQ-260, 261 | done, [spec](pubsub-forms/spec.md): XEP-0346 forms at `pubsub.<domain>` behind `XMPP_Server_Forms` (off by default), each form's completed forms landing in one room under its labels and access rules; the *XMPP Forms* admin page with the SITREP test form, and *Fill in a form* in the room's kebab; the choices left for the PM are the spec's open questions |
| 6.8 | User search and remote room list | PRF-176, SREQ-1267 | done, [spec](remote-rooms/spec.md): join a remote room by its address, browse another server's rooms, XEP-0055 search both ways (answering ours behind `XMPP_Server_User_Search`, off by default and a [profile](profile/spec.md) deviation while off), in the Directory's *Other servers* tab |
| 6.9 | Full JID with resource | SREQ-604 | done, [spec](full-jid/spec.md) |
| 6.10 | Transport security | SREQ-66, 131, 230, 421; PRF-165, 164 | done, [spec](transport-security/spec.md): the `fmn-spiral-6` TLS profile, on under the [FMN profile](profile/spec.md), with trust anchor and revocation list settings, and OCSP with stapling that falls back to the list (D12; fail-closed choice in its Q3) |
| 6.11 | Block file transfers | SREQ-67 | met today, pinned by tests: [spec](file-transfer/spec.md) |
| 6.12 | Event logs and room accounting | SREQ-64, 65, 313, 421 | done, [spec](accounting/spec.md): `xmpp.*` audit events, admin banner, classification and the room's audit events in room exports; the *XMPP security events* audit page lists the events |
| 6.13 | High availability | BA-119 | not built by this project (plan Q12) |
| 6.14 | One mission SPIF, label catalog | CFG-1108, BA-120 | met by the labels work; [administrator checklist](checklist.md) |
| 6.15 | "FMN Spiral 6 profile" preset and health check | all | done, [spec](profile/spec.md): one setting turns on the TLS profile and room administration; deviations are logged and shown in the *FMN profile* tab of the ABAC admin page |
| 6.16 | Extended room info and contact addresses | PRF-2 (XEP-0128); CFG-298, 299, 302–304, 306 | done, [spec](server-info/spec.md): `muc#roominfo` on room disco#info; location, registration and information URL settings published as XEP-0157 `serverinfo` on the domain; product version left unpublished |
| 6.17 | Admin screens and procedures | BA-121 | done (D16): *Server clearances* and *FMN profile* tabs in the ABAC admin page, the *XMPP security events* audit page; the [checklist](checklist.md), and draft [operating procedures](sops.md) for the PM to review |
| 6.18 | Contact lists for remote users | SREQ-130 | deviation (D14): a roster belongs to the user's own server; recorded in the [conformance matrix](conformance.md) |
| 6.19 | Deleting messages over XMPP | none (XEP-0424; SREQ-64 and BA-121 constrain it) | done, [spec](message-retraction/spec.md): an author's delete reaches the other side and an XMPP user's retraction deletes their message here, under the workspace's own delete settings; moderator deletes stay local (PM decision 2026-12-09, from hand test H10) |
| 6.20 | Presence that stays current | SREQ-130, 1233 | done, [spec](presence/spec.md): probes from direct-message partners answered, presence sent on approving a subscription, a contact available while any of their clients is (from hand tests H11, H12) |
| 6.21 | Clients find out they left a room | none (XEP-0045, XEP-0410) | done, [spec](room-rejoin/spec.md): a message from a non-occupant is refused with `not-acceptable` and the room answers self-pings, so a client that lost its place joins again (from the 2026-12-10 `fmn-secret` hand test); Rocket.Chat members of a room on another server notice the same and rejoin (2026-12-14 AWS test) |
| 6.22 | Occupant ids in hosted rooms | none (XEP-0421, XEP-0359) | done, [spec](occupant-id/spec.md): hosted rooms advertise stanza ids and occupant ids and stamp a stable, opaque id per account on presences, live messages, history and archive results, which clients need to retract there (from hand tests H14, H15 in fmn-lobby) |
| 6.23 | No reactions, quotes or threads over XMPP | none (XEP-0201, 0444, 0461 not built) | done, [spec](message-actions/spec.md): in rooms and direct messages federated over XMPP the message toolbar greys out *Add reaction*, *Quote* and *Reply in thread*, each saying why, as for files (PM decision 2026-12-15); refusing them on the server is open (Q1) |

Every requirement of the service instructions, read line by line, is traced in the
[conformance matrix](conformance.md). Administrators start from the
[admin guide](../security-labels/admin-guide.md); the security review is the
[threat model](../security-labels/threat-model.md).

The gap map's other Spiral 6 ids are met today or covered above: SREQ-52, 61, 130, 383 (stored
messages with time-stamps, authenticated users, messaging and presence), SREQ-1233 (four presence
values), SREQ-1266 (one-to-one messages). CFG-300, the client port, does not apply: this package
serves server-to-server links only.

## IQ handling

WI-6.1. The protocol core answers every request IQ (`get` or `set`) through a registry keyed by the
request type and the payload element's name and namespace (`IqRegistry`). Ping, disco#info,
disco#items and the label catalog are registered by the router; later items register their own
through `XMPPServer.handleIq`. A handler may decline a request (`undefined`), and the next one for
the same payload is asked. Per RFC 6120 section 8.2.3, a request without exactly one payload is
answered with `bad-request`, a request no handler answers with `service-unavailable`, and a handler
that throws with `internal-server-error`.

Requests this server sends go through `XMPPServer.requestIq`, which gives each a fresh id and
settles it with the `result` or `error` that comes back from its addressee (`IqTracker`). An answer
from any other address, or under an unknown id, is dropped. A request to a bare address may be
answered by one of its resources. No answer within `iqTimeoutMs` (30 s by default) rejects the
request, and stopping the server rejects every request still waiting.
