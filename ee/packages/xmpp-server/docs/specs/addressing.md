---
status: implemented
standards: [RFC 6122, XEP-0106]
adrs: [0006, 0011, 0015]
code:
  [
    src/jid/,
    src/stream/InboundSession.ts,
    src/service/helpers/jid.ts,
    src/service/helpers/remoteRoom.ts,
    src/service/helpers/xmppUser.ts,
    src/service/XMPPServerService.ts,
    src/muc/RemoteMucSession.ts,
    src/XMPPServer.ts,
    packages/tools/src/isBareJid.ts,
    apps/meteor/server/meteor-methods/messages/createDirectMessage.ts,
    apps/meteor/server/meteor-methods/rooms/addUsersToRoom.ts,
    apps/meteor/server/lib/rooms/createRoom.ts,
    apps/meteor/server/services/federation/utils.ts,
    apps/meteor/ee/server/hooks/xmpp/index.ts,
    packages/models/src/models/Users.ts,
  ]
tests:
  [
    src/jid/escaping.spec.ts,
    src/jid/normalize.spec.ts,
    src/service/helpers/jid.spec.ts,
    src/service/helpers/remoteRoom.spec.ts,
    src/service/helpers/xmppUser.spec.ts,
    src/muc/MucService.spec.ts,
    tests/integration/inbound-addressing.spec.ts,
    tests/integration/muc.spec.ts,
    tests/integration/service-invites.spec.ts,
    tests/integration/service-observer.spec.ts,
    tests/integration/service-unaddressable.spec.ts,
    packages/tools/src/isBareJid.spec.ts,
    apps/meteor/server/services/federation/utils.test.ts,
    apps/meteor/server/lib/rooms/createRoom.test.ts,
    packages/models/src/models/Users.spec.ts,
    tests/end-to-end/direct-messages.spec.ts,
    tests/end-to-end/hosted-muc.spec.ts,
    tests/end-to-end/remote-muc.spec.ts,
  ]
---

# Spec: Addressing

## Summary

How Rocket.Chat users and rooms are named on the XMPP network, how remote addresses are
identified locally, and how domains are compared.

## Motivation

Every other capability sends and receives JIDs. The mapping has to be bijective (a JID
names exactly one user, a user has exactly one JID), survive usernames that are not valid
localparts, and compare domains the way DNS does.

## Behaviour

- **R1** A local user's JID is `<localpart>@<XMPP domain>`, where the localpart is the
  Rocket.Chat username escaped per XEP-0106 when it contains characters a localpart cannot
  carry (space, `"`, `&`, `'`, `/`, `:`, `<`, `>`, `@`, and `\` followed by an escape
  sequence). Inbound localparts are unescaped before the username lookup, which compares
  without case, since a peer may case-map the address it routes, and matches only a user of
  this server: a localpart that unescapes to the username of a remote user, XMPP or Matrix,
  addresses no one, even when a user of this server holds that username in another case.
- **R2** An escaped localpart MUST NOT exceed 1023 bytes (RFC 6122).
- **R3** A remote user is identified by their bare JID: the resource is stripped on every
  inbound stanza, the localpart is lowercased, and the bare JID is the local username of their
  record ([ADR 0006](../adr/0006-remote-users-are-local-users-keyed-by-bare-jid.md)). Peers
  case-map the JIDs they route, so a localpart typed or received in another case names the
  same record.
- **R4** Domains are normalized before any comparison: trimmed, IDNA converted to ASCII, one
  trailing dot removed, lowercased. A domain that does not survive the conversion, holds a
  character a URL host parser would cut at, drop or decode (`/`, `?`, `#`, `\`, `%`,
  inner whitespace), or is left with an empty label (`a..b`, `.a`, `a..`), raises
  `InvalidJidError` and the stanza or stream carrying it is rejected. Normalizing a
  normalized domain changes nothing. An accepted inbound stanza's `from` and `to` carry
  their domains in normalized form, so a remote account has one record and a message one
  event id however the peer spells its domain. A JID a Rocket.Chat user types, opening a DM
  or adding a member to an XMPP room, is taken with its domain normalized the same way,
  internationalized domains included, and its localpart lowercased (R3), so it names the
  record a stanza from that account does.
- **R5** Allow and deny lists are evaluated on normalized domains. A domain on the deny list
  is refused regardless of the allow list; an empty allow list allows every domain.
- **R6** The MUC service domain is `<subdomain>.<domain>`, normalized the same way.
- **R7** When Rocket.Chat joins a remote room on a user's behalf, the occupant's full JID
  uses the fixed resource `rocketchat`.
- **R8** A hosted room's JID is `<escaped room name>@<MUC domain>`, fixed at creation.
- **R9** A remote account has one user record, however many DMs, hosted rooms and remote
  rooms it appears in: every path that knows the sender's real JID upserts the record of
  that bare JID. A remote room that does not tell us an occupant's real JID gets a record of
  its own for them, keyed `<nick>#<room JID>` with the nick escaped per XEP-0106, every `\`
  written `\5c` and not only one that starts an escape sequence, each `#` written `\23`, and
  no whitespace trimmed and no case changed, since nicks that differ only in either belong to
  different occupants.
  No two nick and room pairs share a key: a room's localpart may hold `#` too, but the first
  `#` is always the separator, and `\23` in a nick can only stand for a `#`
  ([remote-muc R6](remote-muc.md), [ADR 0015](../adr/0015-remote-room-occupants-are-the-user-their-disclosed-jid-names.md)).
- **R10** A remote user's display name is the nick they were last seen under: the nick they
  joined a hosted room with, or the one they last spoke under in any room. A record created without a nick (a DM, an invitation, a typed JID)
  is named by its bare JID, and an upsert without a nick keeps the name already stored.
- **R11** No remote address resolves to a local account. A record is created or updated
  only for a `<localpart>@<domain>` address, and only when no user other than a remote XMPP
  user holds that username; otherwise the upsert fails and nothing is stored for the stanza.
- **R12** A username Rocket.Chat is given, opening a DM, creating a room or adding members,
  names an XMPP account only when it is shaped like a bare JID and no user other than a
  remote XMPP user holds it, compared without case. A local user whose username looks like a
  JID, as when a SAML or LDAP sync copies an email address into it, stays that local user:
  they can join rooms that are not XMPP federated, and in XMPP rooms they appear under their
  escaped JID (R1). While that user exists, the XMPP account at the same address cannot be
  named by typing its JID, in any case: Rocket.Chat names the local user instead. When the two
  differ only in case, that account keeps a record of its own (R9), so it can still message
  local users and join hosted rooms; spelled alike, R11 leaves it without one.
- **R13** A local user whose escaped username exceeds the limit of R2 has no JID, and the
  server does not act for them on the XMPP network: their messages and presence stay in
  Rocket.Chat, they are not an occupant of any hosted room, they join no remote room, and
  their invitations are not sent. Every other member and room is served as if that user did
  not exist, and each skip is logged with the user's id.

## Design

`src/jid/escaping.ts` wraps `@xmpp/jid` with the byte limit. `src/jid/normalize.ts` holds
`normalizeDomain` and `isDomainAllowed`; `InboundSession`, `OutboundSession`, `S2SManager`
and the dialback flow call it on every domain they compare. `src/service/helpers/jid.ts` has
`toBareJid` and `domainOfJid` for the service, `localJidOf` and `localUsernameOf` to escape a
local username into its JID and back (R1), and `normalizeUserBareJid` normalizes the
real JIDs remote rooms disclose before they become usernames. `XMPPServerService` resolves
an inbound addressee with `findLocalUser`, which looks the username up without case and skips
every `federated` record in the same query, since a remote record may hold the username in
another case (R1). It takes a local user's JID from `addressOf`, which gives none for a
username past R2, so every entry point skips that user (R13).
`createOrUpdateXMPPUser` in `src/service/helpers/xmppUser.ts` is the upsert behind R9 and R10
for a real JID: it reduces the JID to its lowercase bare form with `normalizeUserBareJid`,
which refuses anything but one localpart and a valid domain (R3). `createOrUpdateRoomOccupant`
is the one for an undisclosed occupant, keyed by `perRoomOccupantJid` with the nick's case
kept. The service looks remote records up through `remoteUsernameOf`, the same spelling. Both
upserts hand the key to
`Users.upsertXMPPUser` in `packages/models`, which stores the record and decides which name
survives. The upsert matches remote XMPP users only, so a username a local user holds hits
the unique index instead of that user (R11). `resolveXMPPUsernames` in `apps/meteor/server/services/federation/utils.ts`
is the lookup behind R12 for rooms: it looks a JID-shaped username up by the spelling given
and its normalized one (R4), without case, and names the local user holding it or else the
normalized JID. `createRoom` resolves a hosted room's members through it, and the `beforeCreateDirectRoom`
and `beforeAddUsersToRoom` hooks take the JIDs it leaves through `filterXMPPJids`. A direct
message is federated by the `federation.beforeCreateDirectMessage` hook, which takes only a
remote XMPP user or a username `createDirectMessage` found no holder for, compared without
case. The service tells local hosted-room members from remote ones by their record, never by
the shape of their username.

## Out of scope

- PRECIS profiles for localparts beyond the case-insensitive lookup of R1 and the lowercasing
  of R3, and structural validation of localparts and resources
  (RFC 7622), wanted by [accreditation-readiness](../intents/accreditation-readiness.md); see
  [ADR 0011](../adr/0011-domain-normalization-is-idna-and-lowercase.md).
- Resource handling for local users: local users have no resource on the wire except in
  remote rooms (R7).
- Serving several XMPP domains.
- Refusing usernames past R2 when a user is created or renamed: Rocket.Chat sets no maximum
  username length.
- Federating a Matrix user added to an XMPP room. Adding them is not refused, and no Matrix
  server hears of the room. The XMPP side treats them as a member of this server: they are an
  occupant of hosted rooms and join remote rooms under their escaped username, which
  addresses no one inbound (R1).

## Known defects

None.

## Open questions

- **Q1** Occupants of a remote room that discloses no real JID are stored under a synthetic
  `<nick>#<room JID>` address (R9). It is a syntactically valid JID but routes nowhere.
  Should such users be marked so the client never offers to DM them?

## References

- RFC 6122, XEP-0106, RFC 7622 (not implemented)
