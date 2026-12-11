---
status: implemented
standards: [XEP-0030, XEP-0045, XEP-0055, XEP-0059, XEP-0128]
code: [src/muc/RemoteMucSession.ts, src/iq/remoteDirectory.ts, src/iq/search.ts, src/xml/dataForm.ts, src/muc/remoteJoin.ts, src/service/remoteDirectory.ts, src/service/XMPPServerService.ts, src/service/configuration.ts, src/service/helpers/fmnProfile.ts, src/config.ts, src/iq/disco.ts, src/XMPPServer.ts, ../../../packages/core-services/src/types/IXMPPServerService.ts, ../../../packages/models/src/models/Rooms.ts, ../../../packages/models/src/models/Users.ts, ../../../apps/meteor/ee/server/api/xmpp/index.ts, ../../../apps/meteor/ee/server/api/xmpp/schemas.ts, ../../../apps/meteor/server/settings/federation-service.ts, ../../../apps/meteor/client/views/directory/tabs/servers/ServersTab.tsx]
tests: [src/service/remoteOccupants.spec.ts, tests/integration/muc.spec.ts, src/iq/search.spec.ts, src/iq/remoteDirectory.spec.ts, src/muc/remoteJoin.spec.ts, src/service/remoteDirectory.spec.ts, src/service/fmnProfile.spec.ts, ../../../apps/meteor/ee/server/api/xmpp/index.test.ts, ../../../apps/meteor/client/views/directory/tabs/servers, tests/end-to-end/remote-rooms.spec.ts]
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
  password-protected and the join carries no password, or the wrong one (R10); or the room refuses
  the join (members-only without membership, banned, full), with the room's own error condition.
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
  the service gives them. The same federation rules as R1 decide whether the service may be asked;
  the clearance of a room's domain is checked only when that room is joined (R1).
- **R5** Each listed room MUST offer Join (R1); Join on a password-protected room asks for its
  password first (R10). A room already joined shows Open.

**Password-protected rooms**

- **R10** A password-protected room (disco#info `muc_passwordprotected`) MUST be joinable with its
  password, which the join presence carries (XEP-0045 section 7.2.6). A join without one is
  refused with `password-required` before anything is mirrored, and the web client then asks the
  user for it. A room that refuses the password given (`not-authorized`) is answered
  `wrong-password`; a room that answers `not-authorized` to a join without a password, without
  having advertised one, is answered `password-required`. Either refusal leaves no group or member
  behind (R3), and the user can try again.
- **R11** The password a join succeeded with MUST be kept with the mirror, never sent to a client,
  and used for every later join of that room by its members: after a restart
  ([ADR 0009](../../adr/0009-one-remote-muc-session-per-local-member.md)), before a member's
  message when their session is gone, and when a member joins by address again. A later successful
  join with another password replaces it. A kept password never lets anyone in who is not yet a
  member: they give it themselves (R10).
- **R12** An invitation (remote-muc R1) that carries a password (XEP-0045 section 7.8.2
  `<password/>`, or the XEP-0249 `password` attribute) MUST join with it and keep it as R11 does.
  When the room refuses the invitee's join with `not-authorized`, because the invitation carried no
  password or a wrong one, the invitee MUST be taken back out of the mirror, and the mirror erased
  when the invitation created it: nobody is left a member of a room they cannot enter. They can
  still join with the password (R10). This narrows remote-muc R1, which adds the invitee whatever
  the room answers (PM request 2026-12-11, Openfire hand test: an invited user was added to a
  password-protected room without being asked for its password).
- **R13** When a room refuses a member's kept password (`not-authorized` on a rejoin, after the room's
  password changed), the refusal MUST be logged; the member stays, without a session, until they
  join by address again with the new password (R10, R11).

**User search (XEP-0055)**

- **R6** A user MUST be able to search another server's user directory (`jabber:iq:search` on the
  domain, or on the search service its disco#items names), filling the fields that server's search
  form offers, and start a direct message with a result. A room directory (a conference service, or
  a `directory/chatroom` identity) is not a user directory, even when it answers `jabber:iq:search`.
  Federation rules as in R1.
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

**Who is in a joined room**

- **R9** Every person a joined remote room shows as an occupant, other than this server's own
  users, MUST become a member of its mirror as soon as one of our sessions sees them: those already
  there when the session joins, and each later arrival. They are recorded as an author is
  (remote-muc R12, ADR 0015): by the real JID the room disclosed to any of our sessions, or by the
  per-room record of their nick. They stay members when they leave, without a system message.
  This widens [remote-muc](../../specs/remote-muc.md) R11, where occupants had no effect on
  membership, and its out-of-scope item on mirroring occupants (PM decision 2026-12-09, hand
  test G3: a Gajim user in a Prosody room was missing from the Rocket.Chat members list).

## Design

**Layers.** The protocol core holds the client side of discovery and search
(`RemoteDirectoryClient` in `src/iq/remoteDirectory.ts`, the XEP-0055 builders and parsers in
`src/iq/search.ts`, XEP-0004 parsing in `src/xml/dataForm.ts`) and the wait for a join's answer
(`awaitRemoteJoin` in `src/muc/remoteJoin.ts`). `RemoteDirectory` (`src/service/remoteDirectory.ts`)
applies Rocket.Chat's rules and models; `XMPPServerService` exposes it as
`joinRemoteRoomByAddress`, `browseRemoteRooms`, `remoteUserSearchForm` and `searchRemoteUsers`.
Because errors lose their class across the service broker, each answers an `{ ok: false, reason,
condition? }` refusal instead of throwing.

**REST.** Four authenticated endpoints under the `federation` licence, validated with ajv and
rate-limited to 30 calls a minute per user: `POST xmpp/rooms.join {roomJid}`,
`GET xmpp/rooms.browse {service, after?}`, `GET xmpp/users.searchForm {server}` and
`POST xmpp/users.search {server, fields}` (at most 20 fields of 256 characters). A refusal is a 400
whose `error` is a translation key, `error-xmpp-remote-<reason>`, or
`error-xmpp-remote-refused-<condition>` for the room conditions XEP-0045 section 7.2 explains;
`details` carries the reason and the remote condition. A direct message with a found user uses the
existing `dm.create` with the JID as username, which already resolves remote users.

**Join (R1 to R3).** The order is: the server runs; the address is a bare room JID; its domain is
neither ours nor the MUC domain and the allow list admits it; the room's disco#info says
it is a conference room, protected by a password only when the join carries one (R10), and, with
labels on, a label it states (an
XEP-0258 `<securitylabel>` or STANAG 4778 `BindingData` in the disco#info query, since XEP-0045 has
no field for it) is one `Abac.permittedXmppPeers` clears the room's domain for. A domain with no
recorded clearance is cleared for no label (security-labels R5), so it can be joined only in a room
that states none; browsing and search ask no clearance, as the PM decided on 2026-12-07 (C1: only
the restrictions R1 requires). Only then is the room
mirrored, through the same code the invitation path uses (`mirrorRemoteRoom`), before the join
presence goes out, so the history the room replays after self-presence finds its group. The 30
seconds of R3 run from the first request. A refusal or a time-out undoes the mirror: the group is
erased when this join created it, otherwise only the user is removed; a time-out also leaves the
room. A user already in the mirror is answered at once with `alreadyMember`, after their session is
rejoined, since sessions do not survive a restart.

**Passwords (R10 to R13).** `POST xmpp/rooms.join` takes an optional `password` (at most 256
characters), passed down to `mucJoinRemoteRoom`, whose join presence carries it in the
`http://jabber.org/protocol/muc` element; a session keeps it for any join it repeats. The kept
password is the mirror's `joinCode`, set with `Rooms.setJoinCodeById` once the room accepts: the
same field a hosted members-only room keeps its XMPP password in (managed-rooms R14), outside the
room fields clients receive. `joinRemoteMUC` reads it for every member's join unless the caller
gives a password. The invitation path waits for the room's answer as a join by address does
(`awaitRemoteJoin`), and undoes the membership on `not-authorized` through the same `undoMirror`.

**Browse (R4, R5).** A server address is asked its disco#info and, when it is not itself a
conference service, the first 20 non-JID items of its disco#items, each 5 seconds at most; the
service found passes the same domain rules. Its rooms are asked 50 at a time with XEP-0059 when it
pages (the next page continues from `<last>` until `<first index>` plus the page reaches `<count>`),
otherwise all of them, cut at 200. Each listed room's disco#info is asked 10 at a time within a
20-second budget, 5 seconds each; a room that does not answer in time is listed without details.
Only items on the service's own domain are listed. A room the user is in shows its local group,
found by `Rooms.findByXMPPMucJids` and the user's subscriptions.

**Search (R6, R7).** Our side finds the search service as browse finds the conference service, and
fetches its form again for each search so the endpoints keep no state; a data form is preferred,
its hidden fields and `FORM_TYPE` go back with the submission, and results are read from the data
form's `reported` and `item`s by their `jid` field, or from legacy `<item jid>` elements. The other
side registers `jabber:iq:search` get and set handlers in the IQ registry for the domain; while
`XMPP_Server_User_Search` is off they answer nothing, so the registry answers
`service-unavailable`, and the domain's disco#info leaves the feature out. The form offers `nick`,
`first` and `last`, legacy and as a data form; a search answers in the shape it came in. An empty
search is answered `not-acceptable`. `Users.findActiveLocalHumansByUsernameAndName` matches the
nickname as part of the username and each name field as part of the full name, case-insensitively,
among active, non-federated users of type `user`, sorted by username, at most 50; a result's first
name is the full name's first word and its last name the rest.

**Screen (R8).** The Directory's `servers` tab, hidden unless `XMPP_Server_Enabled`, has Rooms and
People views. Rooms: a join-by-address field and a server field above a table of rooms (name and
JID, badges, description on wide screens, occupants, then Open or Join) with
*Load more* for the next page and a notice when the list was cut. People: a server field, then the
server's form fields as text inputs and a results table with one column per reported field and a
*Message* action. Joins answer with a toast: success, or the refusal's translated reason. Join on a
password-protected room, and a join by address refused with `password-required`, open a modal
asking for the room's password; a `wrong-password` refusal keeps the modal open with the error
under the field.

**Occupants (R9).** `XMPPServer.remoteOccupantOf` tells our own sessions' nicks apart from other
occupants and gives the real JID any of our sessions was shown. The service adds the roster of
`muc.remoteJoined` and each `muc.remoteOccupantJoined`, through the same member path as authors.

## Out of scope

- Removing an occupant who left from the mirror's members (R9 keeps them).
- Telling an invitee that an invitation could not be used (R12): nothing reaches them; they find
  the room in Other servers.
- Asking members again when a room's password changes (R13).
- Creating rooms on another server.
- Searching our own users from Rocket.Chat through XMPP: the existing Directory does that.

## Known defects

None.

## Open questions

The screen has no Figma design: Claude designs it from the Directory's patterns (G5).

Agent choices for R10 to R13, awaiting the PM (2026-12-11):

- **P1** An invitation that carries the password joins without asking the invitee, as XMPP clients
  do with a password the inviter shared.
- **P2** The kept password is stored as the room's `joinCode`, in clear, as Rocket.Chat stores join
  codes and hosted rooms' passwords.
- **P3** An invitation that cannot be used leaves no trace for the invitee (Out of scope).
