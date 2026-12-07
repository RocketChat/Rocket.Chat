---
status: planned
standards: [XEP-0030, XEP-0045, XEP-0055, XEP-0059, XEP-0128]
code: []
tests: []
---

# Spec: Finding and joining rooms and people on other servers

## Summary

A Rocket.Chat user can join a room hosted on another XMPP server by typing its address, browse
the rooms another server's conference service lists, and search another server's user directory.
Remote users can search ours, within what federation allows. All of it lives in a new tab of the
Directory.

## Motivation

FMN Spiral 6 SREQ-1267 asks that users can find and join chat rooms on other services, and PRF-176
asks for XEP-0055 user search. Today a Rocket.Chat user enters a remote room only by invitation
([remote-muc](../../specs/remote-muc.md) R1, its out-of-scope list), and nothing searches users
across servers. The native project's accepted
[joining-remote-rooms](../../intents/joining-remote-rooms.md) intent describes the join by address;
this spec builds that outcome for the FMN profile without editing the native documents, and adds
the browsing the intent left for later. The PM decided to build it on 2026-12-07
(DEVELOPMENT-PLAN.md D1).

## Behaviour

**Joining by address**

- **R1** A user MUST be able to join an existing room on another server by its bare JID
  (`room@conference.example.org`). The join is refused, with a message naming the reason, when:
  XMPP federation is off; the domain is our own; federation does not allow the domain (the same
  domain rules invitations and links follow); labels are on and the domain has no peer clearance
  covering the room (security-labels R14 applied to the remote room's disco#info, as far as the
  room states its label); the room does not exist (`item-not-found`); the room is
  password-protected (refused, as the native intent decides); or the room refuses the join
  (members-only without membership, banned, full), with the room's own error condition.
- **R2** A joined room MUST be mirrored exactly as an invited one is (remote-muc R1 to R3): the
  same group name and look, one group per remote room, the user added to the existing group when
  another local user already joined it. Only the joining user is added.
- **R3** The join MUST answer the user once the room has accepted or refused it, within 30 seconds;
  no answer in that time is reported as a time-out and leaves no group or member behind.

**Browsing another server's rooms**

- **R4** A user MUST be able to list the rooms of a conference service by its address
  (`conference.example.org`), or of a server whose disco#items names one, through `disco#items`
  (XEP-0030), paged with XEP-0059 when the service supports it and capped at 200 items otherwise.
  Each room shows its name and address and, from its `disco#info` (XEP-0128 `muc#roominfo`), its
  description, occupant count and whether it is members-only, password-protected or moderated, when
  the service gives them. The same federation and clearance rules as R1 decide whether the service
  may be asked at all.
- **R5** Each listed room MUST offer Join (R1); a password-protected room shows why it cannot be
  joined instead. A room already joined shows Open.

**User search (XEP-0055)**

- **R6** A user MUST be able to search another server's user directory (`jabber:iq:search` on the
  domain, or on the search service its disco#items names), filling the fields that server's search
  form offers, and start a direct message with a result. Federation rules as in R1.
- **R7** This server MUST answer `jabber:iq:search` on its domain from servers federation allows,
  while user search is on: the form offers nickname, first and last name; results give each active
  user's JID, nickname (username) and name, at most 50, and never an e-mail address, a deactivated
  user or a bot. While it is off, the search is answered `service-unavailable` and the feature is
  not advertised. A setting turns it on; the [FMN profile](../profile/spec.md) reports it off as a
  deviation.

**The screen**

- **R8** The Directory MUST show an "Other servers" tab while XMPP federation is on. It holds a
  Rooms view (join by address, and browse a server's rooms, R1 to R5) and a People view (search a
  server's directory, R6), following the Directory's existing tabs: the same search field, table,
  empty and error states, and keyboard behaviour.

## Design

The client calls REST endpoints of the XMPP service through Meteor (`xmpp/rooms.join`,
`xmpp/rooms.browse`, `xmpp/users.search`), each needing an authenticated user; the service sends the
IQs with `XMPPServer.requestIq` (WI-6.1) and reuses the invitation path for R2. Joining waits for the
session's self-presence or error presence (remote-muc R5) to answer R3.

## Out of scope

- Password-protected remote rooms: refused (native intent).
- Creating rooms on another server.
- Searching our own users from Rocket.Chat through XMPP: the existing Directory does that.

## Known defects

None.

## Open questions

None. The screen has no Figma design: Claude designs it from the Directory's patterns (G5).
