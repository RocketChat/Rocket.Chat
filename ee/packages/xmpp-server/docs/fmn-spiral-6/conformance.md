# FMN Spiral 6: conformance matrix

Every requirement the FMN Spiral 6 Service Instructions for Text-based Collaboration (v6.0.0, 6
October 2026) place on a chat service provider, read line by line from the document. Each row gives
the spec requirements that meet it and the tests that prove them. This is WI-7.1 in the plan.

Status: **met** (built and tested), **partial** (built in part; the row says what is missing),
**gap** (not built), **waits** (waits on a decision recorded in the linked document), **n/a**
(does not apply to a server-to-server service). Tests are unit and integration suites that run in
CI. The end-to-end suites against Openfire and a second Rocket.Chat have not been run for this
work yet (WI-7.2).

Abbreviations: *SL* is the [security labels spec](../security-labels/spec.md); *MR* is
[managed rooms](managed-rooms/spec.md); *TS* is [transport security](transport-security/spec.md);
*H* is [history](history/spec.md); *AC* is [accounting](accounting/spec.md); *P* is the
[profile](profile/spec.md); *PF* is [forms over pub-sub](pubsub-forms/spec.md). Native specs are in [../specs](../specs).

## Labels

| Id | Requirement | Met by | Tests | Status |
| --- | --- | --- | --- | --- |
| SREQ-59 | Every item-structured IQ and message stanza labelled | SL R1, R10–R13, R16–R18; H R7 for archive items; PF R6, R8 for pub-sub items | `src/service/messageLabels.spec.ts`, `src/muc/MucRoom.spec.ts`, `src/muc/archive.spec.ts`, `src/service/roomHistory.spec.ts`, `src/pubsub/forms.spec.ts`, `src/service/pubsubForms.spec.ts` | met |
| SREQ-1234 | Labels per ADatP-4774 and the ADatP-4778.2 XMPP binding | SL R1, R2; codec in `ee/packages/security-labels` | `ee/packages/security-labels/src/codec/securityLabelElement.spec.ts`, `src/xml/securityLabel.spec.ts` | partial: the wire format is provisional until the STANAG texts are in hand (gate G3) |
| SREQ-60 | Room subject marked with the room's highest classification | SL R15 | `src/muc/MucRoom.spec.ts` | met |
| SREQ-377 | A carried label is shown to the user | labels phase 3: message tag and details | `apps/meteor/client/components/message/content/MessageSecurityLabel.spec.tsx` | met; never checked in a running workspace |
| PRF-8 | Metadata labelling profile (ADatP-4774, 4778, 4778.2) | as SREQ-1234 | as SREQ-1234 | partial, as SREQ-1234 |
| CFG-1108, BA-120 | One mission SPIF; label catalog configured | labels phases 1–2; SL R19 catalog; [checklist](checklist.md) step 1 | `ee/packages/abac/src/security-labels.spec.ts`, `src/iq/catalog.spec.ts` | met |

## Rooms

| Id | Requirement | Met by | Tests | Status |
| --- | --- | --- | --- | --- |
| SREQ-133 | Public/hidden, persistent, password/unsecured, members-only/open, moderated/unmoderated, semi-anonymous rooms | MR R1–R4, R11, R14, R15 | `src/muc/standing.spec.ts`, `src/service/roomStanding.spec.ts`, `src/muc/owner.spec.ts`, `src/service/roomOwner.spec.ts` | met under the FMN profile: a password-protected members-only room and a temporary room only when the room's owner opts in (MR R14, R15) |
| SREQ-134 | Users request membership | MR R12 | `src/muc/register.spec.ts`, `src/service/membershipRequest.spec.ts`, `apps/meteor/ee/server/hooks/xmpp/membershipRequest.spec.ts` | met under the FMN profile: each owner here approves or denies in a direct message |
| SREQ-135 | Occupants see full JIDs in a non-anonymous room | MR R4 | `src/muc/MucRoom.spec.ts` | met |
| SREQ-136 | Moderators see full JIDs in a semi-anonymous room | MR R4 | `src/muc/MucRoom.spec.ts`, `apps/meteor/client/views/room/contextualBar/Info/EditRoomInfo/EditRoomInfo.spec.tsx` | met; set from the room edit panel or the configuration form |
| SREQ-137 | Only moderators change the subject | MR R10 | `src/muc/admin.spec.ts`, `src/service/roomAdmin.spec.ts` | met under the profile |
| SREQ-138 | Moderators remove participants and visitors | MR R9 | `src/muc/admin.spec.ts`, `src/service/roomAdmin.spec.ts` | met under the profile |
| SREQ-139 | Moderators manage voice and the voice list | MR R6, R8, R9 | `src/muc/admin.spec.ts` | met under the profile |
| SREQ-140 | Admins manage moderators | MR R9, R13 | `src/muc/admin.spec.ts`, `src/service/roomAdmin.spec.ts` | met under the FMN profile: a moderator is the Rocket.Chat moderator role, which room moderators grant and owners revoke; an admin cannot revoke another admin, as XEP-0045's ranks say (MR R13) |
| SREQ-141 | Admins ban and manage the ban list | MR R9 | `src/muc/admin.spec.ts`, `src/service/roomAdmin.spec.ts` | met under the profile |
| SREQ-142 | Admins manage the member list | MR R9 | `src/service/roomAdmin.spec.ts` | met under the profile |
| SREQ-144 | Owners name other owners | MR R9 | `src/service/roomAdmin.spec.ts` | met under the profile |
| SREQ-145 | Owners manage the admin list | MR R9 | `src/service/roomAdmin.spec.ts` | met under the profile |
| SREQ-146 | Owners destroy the room | MR R11 | `src/muc/owner.spec.ts`, `src/service/roomOwner.spec.ts`, `src/muc/MucRoom.spec.ts` | met under the profile |
| SREQ-605 | Users see the room subject | native hosted-muc R19; MR R10 | `src/muc/MucRoom.spec.ts` | met |
| SREQ-62 | Room access on a need-to-know basis, managed by moderators | Rocket.Chat room membership and ABAC room attributes; SL R14 | `ee/packages/abac` suites | met |
| SREQ-150 | Warn that conversations are logged | [logged room](logged-room/spec.md) R1 | `src/muc/MucRoom.spec.ts` | met |
| SREQ-1267 | List rooms on federated services | [remote rooms](remote-rooms/spec.md) R1–R5, R8 | `src/iq/remoteDirectory.spec.ts`, `src/muc/remoteJoin.spec.ts`, `src/service/remoteDirectory.spec.ts`, `tests/end-to-end/remote-rooms.spec.ts` | met; password-protected rooms are listed but not joined (remote rooms R1) |
| PRF-2 | Managed chat room: XEP-0004, 0030, 0045, 0059, 0068, 0082, 0128, 0297, 0313 | MR, H; [server info](server-info/spec.md) R1–R3 for 0128; native hosted-muc, service-discovery | as above; `src/iq/disco.spec.ts`, `src/muc/MucService.spec.ts` | met; room info leaves out owners' JIDs and the language (server info out of scope) |

## History and messaging

| Id | Requirement | Met by | Tests | Status |
| --- | --- | --- | --- | --- |
| SREQ-52 | Message content preserved | Rocket.Chat message store; native direct-messages, hosted-muc | native suites | met |
| SREQ-85 | One-to-one dialogs preserved with time-stamps | Rocket.Chat message store | native suites | met |
| SREQ-383 | Rooms preserved with time-stamps | H R1–R7 | `src/muc/history.spec.ts`, `src/muc/archive.spec.ts` | met |
| SREQ-1266 | Private messages between users | native direct-messages | native suites | met |
| SREQ-130 | Instant messaging, presence and contact lists | native direct-messages, presence | native suites | deviation (PM, 2026-12-07, D14): Rocket.Chat keeps no contact list (roster) for remote users; a roster belongs to the user's own server, and Rocket.Chat users reach remote users through direct messages and rooms |
| SREQ-1233 | Presence values away, chat, dnd, xa | native presence | `src/service/helpers/presence.spec.ts` | met |
| SREQ-604 | Users identified by full JID | [full JID](full-jid/spec.md) R1–R3 | `src/jid/resource.spec.ts`, `tests/integration/routing.spec.ts` | met |
| SREQ-67 | All file transfers blocked | [file transfer](file-transfer/spec.md) R1–R4 | `src/router/fileTransfer.spec.ts`, `src/service/messageLabels.spec.ts` | met |

## Security, transport and accounting

| Id | Requirement | Met by | Tests | Status |
| --- | --- | --- | --- | --- |
| SREQ-61 | Authenticated user access | Rocket.Chat sign-in; S2S links authenticate their domain (native s2s-connectivity) | native suites | met |
| SREQ-63 | Secure log-on when not integrated with the mission IAM | Rocket.Chat sign-in, 2FA, SAML and LDAP | — | met by Rocket.Chat itself; not part of this work |
| SREQ-66 | TLS with mutual authentication between servers | TS R2; P R1 | `src/s2s/tlsProfile.spec.ts`, `tests/integration/transport-security.spec.ts` | met under the profile |
| SREQ-131 | Dialback supported on every link | native s2s-connectivity; TS R2 | native suites, `tests/integration/transport-security.spec.ts` | met |
| SREQ-230 | Path, validity and revocation checks on certificates | TS R2, R3, R7–R11; P R2, R3 | `src/stream/XmppStream.spec.ts`, `src/s2s/ocsp.spec.ts`, `tests/integration/transport-security.spec.ts`, `tests/integration/ocsp.spec.ts` | met (D12): OCSP with stapling, falling back to the configured list; refusing a peer neither can decide (TS Q3) awaits confirmation |
| SREQ-421 | Operator told when a certificate check fails | TS R4; AC R1, R2 | `src/service/securityEvents.spec.ts` | met |
| PRF-165, PRF-164 | TLS 1.3, with the RFC 9325 TLS 1.2 fallback | TS R1, R5 | `src/s2s/tlsProfile.spec.ts` | met under the profile |
| SREQ-64 | Events logged by every chat server | AC R1, R3 | `src/service/securityEvents.spec.ts` | met |
| SREQ-65 | Logs carry user ids, times, key events, admin actions | AC R1, R3 | `src/service/securityEvents.spec.ts` | met; auditors list the `xmpp.*` events on the XMPP security events page |
| SREQ-313 | Full room accounting with classifications | AC R4, R5; Rocket.Chat room export with the room's audit events | `apps/meteor/server/lib/dataExport/messageClassification.test.ts`, `apps/meteor/server/lib/dataExport/roomAuditEvents.test.ts` | met |

## Profiles and configuration

| Id | Requirement | Met by | Tests | Status |
| --- | --- | --- | --- | --- |
| PRF-3 | Core: RFC 6120–6122, XEP-0012, 0045, 0054, 0106, 0115, 0160, 0199, 0202, 0203, 0220 | native specs; [info handlers](info-handlers/spec.md) R1–R7; H R3 for 0203 | `src/iq/info.spec.ts`, `src/iq/caps.spec.ts`, `src/iq/disco.spec.ts`, `tests/integration/server-caps.spec.ts` and native suites | met; caps are a stream feature of the server domain, not in users' presence (info handlers R6) |
| PRF-175 | Pub-sub: XEP-0060 with 0004, 0030, 0059, 0068, 0082, 0131 | PF R1–R4, R8: publish, retrieve items (XEP-0059 paging), subscribe, retrieve subscriptions and event notifications on form nodes; 0030 discovery; 0082 date-times | `src/pubsub/forms.spec.ts`, `src/service/pubsubForms.spec.ts`, `tests/end-to-end/pubsub-forms.spec.ts` | met for form nodes while `XMPP_Server_Forms` is on; generic nodes out of scope (PF); no XEP-0131 headers are sent; the end-to-end suite was not run |
| PRF-118 | Data forms: XEP-0346 with 0004, 0068, 0122, 0141 | PF R2, R5, R11: template and submitted nodes, FORM_TYPE, XEP-0122 datatypes, ranges and patterns, one XEP-0141 page in field order; MR R11 for room configuration forms | `src/pubsub/template.spec.ts`, `src/pubsub/forms.spec.ts`, `src/service/helpers/formDefinition.spec.ts`, `src/muc/owner.spec.ts` | met while `XMPP_Server_Forms` is on; XEP-0141 beyond field order out of scope (PF) |
| SREQ-260, SREQ-261 | Structured data through forms; forms discoverable | PF R2, R7, R9, R11, R12 | `src/service/pubsubForms.spec.ts`, `apps/meteor/ee/server/api/xmpp/forms.test.ts`, `tests/end-to-end/pubsub-forms.spec.ts` | met while `XMPP_Server_Forms` is on |
| PRF-176 | Information discovery (XEP-0055 search) | [remote rooms](remote-rooms/spec.md) R6, R7 | `src/iq/search.spec.ts`, `src/service/remoteDirectory.spec.ts`, `tests/end-to-end/remote-rooms.spec.ts` | met while `XMPP_Server_User_Search` is on, which the [profile](profile/spec.md) reports as a deviation when off |
| PRF-63 | Internationalization profile, mandatory for client applications | Rocket.Chat clients' i18n | — | not assessed: a client requirement, outside this server work |
| CFG-298, 181, 299, 302–304, 306 | Service configuration: domain name, S2S port, location, URLs, version | `XMPP_Server_Domain`, `XMPP_Server_Port` (CFG-299); `XMPP_Server_Location`, `XMPP_Server_Registration_URL`, `XMPP_Server_Information_URL` published as XEP-0157 `serverinfo` ([server info](server-info/spec.md) R4, R5, CFG-302–304); the rest is operator documentation | `src/iq/disco.spec.ts`, `src/service/serverInfo.spec.ts` | partial: the friendly domain name (CFG-181) and the product version (CFG-306) are operator documentation, not published (server info out of scope) |
| CFG-300 | C2S port | — | — | n/a: server-to-server only |
| CFG-305, BA-119 | Load balancing; high-availability server | — | — | gap: one process serves a domain (WI-6.13, plan Q12) |
| CFG-1109 | Server IP address for ACLs | operator documentation | — | n/a for the code |
| BA-121 | Chat standing operating procedures | [checklist](checklist.md) for setup, [operating procedures](sops.md) for routine, changes and incidents | — | draft procedures written (D16), to be reviewed by the PM and adapted per mission |

## What this leaves

- Decisions: pub-sub intent Q1–Q4, server info Q1–Q3, the STANAG texts (G3).
- Not built: high availability.
- Not run: the end-to-end suites against Openfire and a second Rocket.Chat (WI-7.2).
