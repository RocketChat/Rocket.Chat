---
status: implemented
standards: [XEP-0045, XEP-0128, XEP-0157, XEP-0068]
code: [src/iq/disco.ts, src/muc/MucService.ts, src/muc/MucRoom.ts, src/muc/standing.ts, src/config.ts, src/service/configuration.ts, src/service/XMPPServerService.ts, src/service/helpers/roomStanding.ts, ../../../apps/meteor/server/settings/federation-service.ts]
tests: [src/iq/disco.spec.ts, src/muc/MucService.spec.ts, src/service/roomStanding.spec.ts, src/service/serverInfo.spec.ts]
---

# Spec: Extended room info and contact addresses

## Summary

Disco#info says more than its features. A hosted room adds its description, subject and number of
occupants (XEP-0128, `muc#roominfo`). The server domain adds where the service runs and where to
read about it or ask for an account (XEP-0157, `serverinfo`), from three new settings.

## Motivation

FMN Spiral 6 PRF-2 lists XEP-0128 in the managed chat room profile, and XEP-0045 section 6.4 uses
it for extended room information. The service instructions also list configuration parameters for
the XMPP service (TIN-138, Annex E): CFG-298 the service, CFG-181 a friendly domain name, CFG-299
the S2S port, CFG-302 the country or location, CFG-303 a registration URL, CFG-304 an information
URL, CFG-306 the product version. Rocket.Chat had settings for the domain and the port only. The
product manager decided on 2026-12-07 to publish the location and URLs as XEP-0157 contact
addresses on the server domain (D15), and to send extended room info (D11). This is WI-6.16; it has
no intent document of its own.

What disco may reveal is already limited: hidden rooms are never listed (service-discovery R4), a
user's existence is not confirmed to a server they have not talked to (info handlers), and a
labelled subject reaches only cleared occupants (security-labels R15). The new fields keep to that.

## Behaviour

**Extended room info (PRF-2)**

- **R1** Disco#info on a hosted room MUST carry a `muc#roominfo` result form (XEP-0045 section 6.4,
  XEP-0128) with `muc#roominfo_description` (the Rocket.Chat room description), `muc#roominfo_subject`
  (the topic), `muc#roomconfig_changesubject` false (occupants do not change the subject; moderators
  do, managed-rooms R10) and `muc#roominfo_occupants` (every occupant, Rocket.Chat members and remote
  occupants alike). A description or subject the room does not have is left out.
- **R2** A public room MUST give the form to anyone. A hidden room MUST give it only to a requester
  whose bare JID occupies the room; anyone else gets the room's type alone (managed-rooms R1).
- **R3** When the room's subject is sent with a security label (security-labels R15), the form MUST
  leave out the subject and the description: a disco result carries no label, and the asking server's
  clearance is not checked. The form never names an occupant (`muc#roominfo_contactjid`).

**Contact addresses (CFG-298, 299, 302–304, 306)**

- **R4** The settings *Country or Location* (`XMPP_Server_Location`, CFG-302), *Registration URL*
  (`XMPP_Server_Registration_URL`, CFG-303) and *Information URL* (`XMPP_Server_Information_URL`,
  CFG-304) MUST be published in disco#info on the server domain, in a result form with FORM_TYPE
  `http://jabber.org/network/serverinfo` (XEP-0157):
  - the information URL as `support-addresses`;
  - the location as `{https://rocket.chat/xmpp/serverinfo}location`;
  - the registration URL as `{https://rocket.chat/xmpp/serverinfo}registration`.

  XEP-0157 registers no field for the last two, so they take names in Rocket.Chat's namespace, in
  the Clark notation XEP-0068 asks for fields added to a form type someone else manages. A change
  MUST be published from the next query, without restarting the server, and changes the domain's
  capabilities (info-handlers R6), which count the form.
- **R5** A setting that is empty or blank MUST publish no field, and with none set the domain MUST
  send no `serverinfo` form. Neither the MUC domain nor a room publishes them.

CFG-299 is the existing `XMPP_Server_Port` setting. CFG-306, the product version, is not published:
see Out of scope.

## Design

`buildServerInfo` (`src/iq/disco.ts`) adds the `serverinfo` form after the domain's features, so the
caps hash covers it with no extra step. The core reads the values through a `serverInfo` getter in
its configuration, which the service keeps current when settings change; unlike the listener
settings it is not part of the configuration fingerprint, so publishing a new address does not drop
the server's links.

Room info comes from what the core already holds for a room: its subject and occupants, plus the
description, which the service now registers with the room's other settings (`hostedRoomSettings`)
and so follows every room update. The room tells disco whether its subject is labelled. Whether the
requester occupies a hidden room is read from the occupants' real JIDs.

These change the native [service-discovery](../../specs/service-discovery.md) spec's out-of-scope
list (XEP-0115, XEP-0128) without editing it. Neither form sits behind the
[FMN profile](../profile/spec.md): the room form tells no more than a public room's members see,
and the contact addresses are empty until an administrator sets them.

## Out of scope

- `muc#roominfo_contactjid`: naming a room's owners would confirm that users exist to any server
  that asks, which the info handlers rule out.
- `muc#roominfo_lang` (Rocket.Chat rooms have no language), `muc#roominfo_logs`,
  `muc#roominfo_ldapgroup`, `muc#maxhistoryfetch` and `muc#roomconfig_pubsub`.
- The product version (CFG-306): publishing it tells an attacker which flaws to try, and software
  version (XEP-0092) is a Spiral 4 requirement only (info handlers). The administrator reports it
  from the workspace's own information page.
- A friendly domain name (CFG-181) and the other XEP-0157 addresses (abuse, admin, feedback, sales,
  security, status).
- Checking that the URLs are URLs: XEP-0157 says its values SHOULD be URIs, and the setting
  descriptions say what to enter.

## Known defects

None.

## Open questions

- **Q1** A room's disco identity is named by its subject (native service-discovery R5), even when
  the subject is labelled. R3 keeps the subject out of the form; should the identity fall back to
  the room's id for a labelled subject too? That changes a native requirement.
- **Q2** The information URL is published as `support-addresses`, the nearest field XEP-0157
  registers, and the location and registration URL under Rocket.Chat's own names. Does an FMN
  interop check expect other names?
- **Q3** Should extended room info wait for the FMN profile, like room administration?

## References

- XEP-0045 section 6.4 and the `muc#roominfo` FORM_TYPE; XEP-0128 Service Discovery Extensions;
  XEP-0157 Contact Addresses for XMPP Services; XEP-0068 Field Standardization for Data Forms.
- FMN Spiral 6 Service Instructions for Text-based Collaboration v6.0.0: PRF-2; Annex E, TIN-138,
  CFG-298, 181, 299, 302–306.
- [Managed rooms](../managed-rooms/spec.md) R1, R10; [info handlers](../info-handlers/spec.md) R6;
  [security labels](../../security-labels/spec.md) R15.
