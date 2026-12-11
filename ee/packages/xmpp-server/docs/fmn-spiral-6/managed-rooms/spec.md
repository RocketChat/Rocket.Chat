---
status: implemented
standards: [XEP-0045]
code: [src/muc/MucRoom.ts, src/muc/stanzas.ts, src/muc/standing.ts, src/muc/admin.ts, src/muc/owner.ts, src/muc/register.ts, src/muc/MucService.ts, src/iq/disco.ts, src/config.ts, src/XMPPServer.ts, src/service/XMPPServerService.ts, src/service/helpers/roomStanding.ts, src/service/helpers/membershipRequest.ts, ../../../packages/core-typings/src/IRoom.ts, ../../../packages/core-typings/src/ServerAudit/IAuditServerXmppEvent.ts, ../../../apps/meteor/ee/server/hooks/xmpp/index.ts, ../../../apps/meteor/ee/server/hooks/xmpp/membershipRequest.ts, ../../../apps/meteor/client/navbar/NavBarPagesGroup/actions/CreateChannelModal.tsx, ../../../apps/meteor/client/views/room/contextualBar/Info/EditRoomInfo/EditRoomInfo.tsx, ../../../apps/meteor/client/views/room/contextualBar/Info/EditRoomInfo/useEditRoomInitialValues.ts, ../../../apps/meteor/client/lib/rooms/roomTypes/private.ts, ../../../apps/meteor/server/lib/rooms/roomTypes/private.ts, ../../../apps/meteor/server/meteor-methods/rooms/saveRoomSettings.ts, ../../../apps/meteor/server/meteor-methods/rooms/addRoomModerator.ts, ../../../packages/rest-typings/src/v1/rooms.ts, ../../../packages/core-services/src/types/IRoomService.ts, ../../../apps/meteor/server/services/room/service.ts, ../../../apps/meteor/client/views/audit/utils/xmppSecurityEventRow.ts]
tests: [src/muc/standing.spec.ts, src/muc/admin.spec.ts, src/muc/owner.spec.ts, src/muc/register.spec.ts, src/service/roomStanding.spec.ts, src/service/roomAdmin.spec.ts, src/service/roomOwner.spec.ts, src/service/membershipRequest.spec.ts, ../../../apps/meteor/ee/server/hooks/xmpp/membershipRequest.spec.ts, ../../../apps/meteor/client/views/room/contextualBar/Info/EditRoomInfo/EditRoomInfo.spec.tsx, ../../../apps/meteor/client/lib/rooms/roomTypes/private.spec.ts, ../../../apps/meteor/server/meteor-methods/rooms/saveRoomSettings.test.ts, ../../../apps/meteor/server/services/room/service.test.ts, ../../../apps/meteor/client/views/audit/utils/xmppSecurityEventRow.spec.ts, tests/end-to-end/hosted-muc.spec.ts]
---

# Spec: Managed rooms

## Summary

A hosted room tells XMPP users what kind of room it is, and what each occupant may do in it, from
its Rocket.Chat settings and roles: public or hidden, open or members-only, protected by a password
or not, moderated or not, and who may see occupants' real JIDs. Owners, admins and moderators on
other servers can manage the room from their XMPP client, with the same rights Rocket.Chat gives
their account in the room, and users on other servers can ask its owners for membership. Under the
FMN profile an owner may also give a members-only room a password, or make the room temporary.

## Motivation

FMN Spiral 6 asks a chat service for every XEP-0045 room type (SREQ-133) and for the full set of
room management functions: membership requests, real JIDs by room type, who may change the
subject, kicking, voice, moderator, ban, member, admin and owner lists, and destroying the room
(SREQ-134 to 146, PRF-2). The native [hosted-muc](../../specs/hosted-muc.md) spec leaves room
configuration, owner and admin requests and every moderation but kicking out of scope, and the
native feature list marks room administration from XMPP clients "No" for its first release.

Rocket.Chat already holds what these requirements describe: room types, join codes, read-only
rooms, mutes, bans, and the owner and moderator roles. This spec shows that state to XMPP users
and lets them change it, rather than keeping a second copy in the protocol core.

## Behaviour

**Room types (SREQ-133)**

- **R1** A hosted room MUST describe its type in `disco#info` from its Rocket.Chat settings:
  `muc_public` and `muc_open` for a public channel, `muc_hidden` and `muc_membersonly` for a
  private group; `muc_passwordprotected` when the room has a join code, `muc_unsecured`
  otherwise; `muc_moderated` when it is read-only, `muc_unmoderated` otherwise;
  `muc_nonanonymous` or `muc_semianonymous` as R4 decides; and `muc_persistent`, since a
  Rocket.Chat room outlives its occupants, or `muc_temporary` for a room its owner made temporary
  (R15).
- **R2** A join to a public room with a join code MUST carry `<password/>` equal to the code,
  unless the joiner is already a member of the Rocket.Chat room. Otherwise it MUST be refused with
  `not-authorized` (XEP-0045 §7.2.6). The code never leaves Rocket.Chat. R14 covers a members-only
  room with a password.
- **R3** A hosted room MAY be read-only. In a read-only room only owners, admins and members
  given voice may speak (R6). Creating an XMPP federated room that is read-only MUST be allowed;
  one that is Matrix federated, encrypted or broadcast stays refused.
- **R4** A room is non-anonymous unless it is set to show real JIDs to moderators only. In a
  non-anonymous room every occupant's presence MUST carry their real JID, and each joiner's own
  presence MUST carry status code 100 (XEP-0045 §7.2.3, SREQ-135). In a semi-anonymous room an
  occupant's real JID MUST be sent only to moderators (SREQ-136).
  - The owner sets it from the configuration form (R11), or in Rocket.Chat with the room edit
    panel's "Show members' addresses to moderators only" toggle. The toggle MUST be shown only for
    a room this server hosts over XMPP, and `rooms.saveRoomSettings` MUST refuse the setting
    (`xmppWhois`, `anyone` or `moderators`) for any other room.
  - When the setting changes while the room has remote occupants, each of them MUST receive a
    groupchat message from the room with status code 173 (now semi-anonymous) or 172 (now
    non-anonymous), XEP-0045 §10.2.1, followed by every other occupant's presence as the new
    setting shows it, so a participant's client replaces the real JIDs it was shown before.

**Affiliations and roles**

- **R5** Each occupant's affiliation MUST follow their Rocket.Chat standing in the room:
  `owner` for the owner role, `admin` for the moderator role, `member` for any other member, and
  `none` for an occupant who is not a member. A banned user is `outcast` and never an occupant.
- **R6** Each occupant's role MUST follow from their affiliation and voice: owners and admins
  are `moderator`; anyone else is `visitor` when muted, or, in a read-only room, when not given
  voice; and `participant` otherwise. This holds for Rocket.Chat members and XMPP occupants alike.
- **R7** When an occupant's affiliation or role changes in Rocket.Chat (a role given or taken,
  a mute or unmute, the room made read-only or not), every remote occupant MUST receive that
  occupant's new presence, and the occupant themself with status code 110 (XEP-0045 §8.3, §9).
  Nothing is sent when neither changed.
- **R8** A `groupchat` message from a `visitor` MUST be refused with `forbidden` and is neither
  reflected nor stored (XEP-0045 §7.4).

**Administration from XMPP**

These hold while room administration is on, which the [FMN profile](../profile/spec.md) turns on. While it is
off, an admin or owner request (`muc#admin`, `muc#owner`) is answered `service-unavailable` and a
subject change `forbidden`.

- **R9** Moderators MUST be able to kick (SREQ-138), grant and revoke voice and read the voice
  list (SREQ-139). Admins MUST be able to grant and revoke moderator status (SREQ-140), ban and
  read the ban list (SREQ-141), grant and revoke membership and read the member list
  (SREQ-142). Owners MUST be able to manage the owner and admin lists (SREQ-144, 145).
  - XEP-0045's ranks hold: a role change needs a moderator in the room, and MUST be refused with
    `not-allowed` on anyone ranked admin or above (§8.2, §8.4); an affiliation change needs an
    admin, and MUST be refused with `not-allowed` when it reaches admin or above, unless an owner
    asks (§9, §10). A requester below these ranks MUST get `forbidden`.
  - Each change MUST be made in Rocket.Chat as the requester's account, so Rocket.Chat's
    permissions also decide: a refusal there is answered `not-allowed`, and removing the last
    owner `conflict`. A kick, a voice change and an affiliation change are a removal, a mute or
    unmute, and a ban, membership or the owner or moderator role. Making a moderator gives the
    Rocket.Chat moderator role, which is the `admin` affiliation (R5): Rocket.Chat has no
    visit-only moderator.
  - Changes in one request are made in order; the first one refused answers the request, and the
    ones before it stay made.
  - A banned occupant MUST leave the room at once, with status code 301. A kicked occupant leaves
    when Rocket.Chat removes them, with 307 (hosted-muc R9); so does a member removed from a
    members-only room, where XEP-0045 asks for 321.
  - The voice and moderator lists come from the room's occupants; the affiliation lists from
    Rocket.Chat, read by admins (member and ban lists) and owners (all).
- **R10** Only moderators MAY change the subject, and only when Rocket.Chat lets them edit the
  room; the change becomes the room's topic, which every occupant then receives (hosted-muc R19).
  Anyone else's change MUST be refused with `forbidden` (SREQ-137).
  - In an ABAC-managed room the topic, announcement and description cannot change, as in
    Rocket.Chat's own edit panel: a new subject MUST be refused with `forbidden`, and a form that
    changes the description with `not-allowed` carrying Rocket.Chat's reason (R11).
- **R11** Owners MUST be able to read and submit the room configuration form (XEP-0045 §10.2) and
  to destroy the room (§10.9, SREQ-146). Anyone else MUST get `forbidden`.
  - The form shows the room's name, description, type (public and open, or hidden and
    members-only), password protection, moderation, who sees real JIDs and whether the room is
    persistent, from Rocket.Chat. It MUST NOT carry the password (R2); an empty password field
    keeps the current one.
  - A submitted form MUST be made in Rocket.Chat as the owner's account, so Rocket.Chat's
    permissions also decide: a refusal there is answered `not-allowed`. Only the fields it carries
    change; a field this room does not offer is ignored.
  - A form MUST be refused with `not-acceptable` when it makes a room both public and
    members-only, or password protected without a password. Without the FMN profile it MUST also
    be refused when it makes the room temporary or gives a password to a room that is not public
    (R14, R15).
  - A destroy MUST delete the Rocket.Chat room as the owner's account. Each remote occupant then
    receives their own unavailable presence carrying `<destroy/>` and the owner's reason.
  - A room deleted in Rocket.Chat closes the same way, without a reason.

**Membership requests**

- **R12** A user on another server MUST be able to ask for membership of a members-only room with
  the registration form (XEP-0045 §7.10, SREQ-134), while room administration is on; while it is
  off the request is answered `service-unavailable`.
  - A get MUST be answered with the `muc#register` form: the nickname, which it needs, and the
    given name, family name, email address, web page and FAQ entry, which it does not. A member
    asking MUST be told they are registered already (`<registered/>`).
  - A submitted form MUST reach every owner of the room on this server as a direct message from
    `rocket.cat`, carrying the requester's JID, nickname and the fields they filled in, and Approve
    and Deny buttons. The request is then answered with an empty result; a cancelled form with a
    result and nothing sent.
  - Approve MUST make the requester a member as the approving owner, so Rocket.Chat's
    permissions decide. Deny MUST record the refusal and change nothing. Either MUST replace the
    buttons of every owner's copy with who decided, so a request is decided once.
  - A request MUST be refused with `conflict` from a member, `forbidden` from a banned user,
    `not-allowed` for an open room, from a server not cleared for the room or a JID a user of
    this server holds, or when no owner is on this server, `item-not-found` for a room that does
    not exist, and `bad-request` for a form without a nickname or of another type.
  - The request, the approval and the denial MUST be audit events
    (`xmpp.room.membership.requested`, `.approved`, `.denied`) naming the room and the requester,
    with the nickname asked for or the owner who decided.

**Under the FMN profile**

These widen R9 and R11 for the rooms whose owner opts in, and only while the
[FMN profile](../profile/spec.md) is on.

- **R13** A room moderator (`admin`) MUST be able to grant moderator status to a member or
  participant (SREQ-140). Rocket.Chat lets only owners and workspace admins set its moderator
  role (`set-moderator`), so the room makes the change on the requester's behalf once it checks
  they hold the moderator role in it, and the audit event `xmpp.room.moderator.granted` names the
  requester and the new moderator. An owner still grants as themself (R9). Revoking stays with
  owners: the occupant is then an `admin`, whom XEP-0045's ranks keep from another admin's change
  (`not-allowed`). No other permission or path changes.
- **R14** An owner MAY give a members-only room a password: in Rocket.Chat, from the edit panel's
  join code, which a private group this server hosts over XMPP then offers, or from the
  configuration form (R11). The room then shows `muc_passwordprotected` (R1).
  - A remote user entering it MUST carry the password, members included; otherwise the join MUST
    be refused with `not-authorized`, recorded as `wrong-password`. A non-member is still refused
    as members-only. Members on this server use Rocket.Chat and are not asked, and an
    archive query is not.
- **R15** An owner MAY make a room temporary, submitting `muc#roomconfig_persistentroom` as `0`,
  and persistent again with `1`. The room is marked temporary, shows `muc_temporary` (R1) and a
  persistent field that is off in the form.
  - When the last member of a temporary room leaves, whether a user of this server leaves it or is
    removed in Rocket.Chat or a remote member gives up their membership (R16), the room MUST be
    deleted as the system,
    and the audit event `xmpp.room.temporary.deleted` MUST record it. No other room is deleted
    this way, nor a temporary one while the profile is off.

**Remote members of hosted rooms**

- **R16** In every hosted room, open or members-only, an `unavailable` presence from a remote
  member MUST end their occupancy only: their membership stays, as XEP-0045 keeps an affiliation
  apart from presence. This replaces the membership removal of
  [hosted-muc R8](../../specs/hosted-muc.md); R8's broadcast of the leave still applies. Going
  offline, closing the client or a dropped connection is not leaving the room, and a member who
  left this way still sees the room in Rocket.Chat's member list.
  - The membership ends when an owner or admin removes them in Rocket.Chat or over XMPP (R9), or
    when they give it up with a registration removal (`<remove/>` in `jabber:iq:register`,
    XEP-0077 §3.2) sent to the room's bare JID. That request MUST be answered with an empty
    result, and the user, if present, removed from the live room. It MUST be refused with
    `item-not-found` from a non-member, `forbidden` from a banned user, and `not-allowed` from
    the room's last owner. Giving up a membership stays possible while room administration is
    off, since it is then the only way a remote member leaves a room for good.

## Design

`src/muc/standing.ts` holds the XEP-0045 rules: the role an affiliation and voice give, and
whether an occupant may see another's real JID. The room keeps each occupant's affiliation and
role, and a room description (`password`, `moderated`, `whois`) the service registers with it.

The service reads an occupant's standing from their subscription and the room: subscription
roles, `muted` and, for a read-only room, `unmuted`. It registers each room again when the room
changes (`watch.rooms`) and gives the core the standing of the member whose subscription changed
(`watch.subscriptions`); the room sends presence only for an occupant whose standing changed.

Who sees real JIDs is kept on the room as `xmppFederation.whois` (`anyone` or `moderators`),
absent meaning `anyone`. R11's configuration form sets it, and so does the edit panel's toggle
(R4): the panel sends it to `rooms.saveRoomSettings` as `xmppWhois`, whose validator accepts it only
for a room this server hosts over XMPP and whose saver writes it with `Rooms.setXMPPFederationById`.
The room change (`watch.rooms`) gives the core the new setting.

Admin requests are IQs to the room's bare JID, answered through the IQ registry (WI-6.1).
`src/muc/admin.ts` reads them and holds the rank rules; the room resolves nicks to bare JIDs and
hands each change to a delegate, `administerRoom`, and affiliation lists to `listRoomAffiliation`.
The service runs each change through the Room service methods that act as a user
(`removeUserFromRoomAs`, `setMemberVoice`, `setUserBanned`, `addUsersToRoomAs`,
`addUserRoleRoomScoped`, `removeUserRoleRoomScoped`), since it runs in its own process. A subject
change goes to `changeRoomSubject`, which checks `edit-room` before saving the topic. The presence
that tells occupants of a change comes back through R7.

Owner requests take the same path: `src/muc/owner.ts` reads and builds the `muc#roomconfig` form,
and the room hands the request to `roomConfiguration`, `configureRoom` or `destroyRoom`. The service
checks the requester owns the room, maps the form to Rocket.Chat's room settings and saves them
through `saveRoomSettingsAs`; who sees real JIDs it keeps on the room itself and gives the core at
once. A destroy goes through `eraseRoomAs`.

A moderator grant reaches the service as its own change (`{ moderator: true }`), not as an
affiliation. An owner's goes through the moderator role like any affiliation change. A room
moderator's goes to `addModeratorForRoomModerator`, which checks the requester holds the
moderator role in the room and calls `addRoomModerator` without its `set-moderator` check (R13).

Membership requests are IQs in `jabber:iq:register` to the room's bare JID (R12).
`src/muc/register.ts` reads and builds the `muc#register` form; the room hands the request to a
delegate, `requestMembership`, which the service gives only while room administration is on. The
service checks the request, makes the requester's user record, and sends each local owner a
direct message from `rocket.cat` through the Message service, with UiKit blocks for a core UiKit
app, `xmpp-membership-core` (`apps/meteor/ee/server/hooks/xmpp/membershipRequest.ts`). Each button
carries the room, the requester and the ids of every owner's copy. The app checks the clicker
reads that copy and owns the room, adds the requester with `addUsersToRoomMethod` as them,
records the decision, and replaces the decision block of every copy.

A members-only room's password is its Rocket.Chat join code (R14). The private group directives,
on the server and the client, offer the join code for a group this server hosts over XMPP while
`XMPP_Server_FMN_Profile` is on; that setting is public so the client can read it. The join check
asks a member of such a room for the code too.

A temporary room is marked on the room as `xmppFederation.temporary` (R15), written with
`Rooms.setXMPPFederationById` and given to the core with the room's other settings. When a member
leaves a temporary room, after `removeHostedRoomMember` or a remote member's registration removal, the service
asks the Room service's `deleteEmptyRoom`, which deletes the room only if nobody belongs to it any
more.

A room deleted in Rocket.Chat is closed in the core: each remote occupant gets its own unavailable
presence carrying `<destroy/>` and the reason, if any (XEP-0045 §10.9), and the room leaves the
registry, so discovery no longer lists or describes it. This is what native hosted-muc D4 asks
for; its entry and its skipped test are left for that project to retire.

The join check (R2) is part of the join authorization delegate, which already reads the room
and the joiner's subscription. `authorizeMucJoin` gets the password the join carried, and a
refusal is recorded as `wrong-password` (accounting R1). An admitted joiner who is not yet a
member is given `member`, since admission makes them one (hosted-muc R7).

R3 drops read-only from the options the creation hook refuses, and the creation modal keeps its
read-only switch on for XMPP federated rooms. The room's edit panel already let a hosted room
become read-only.

## Out of scope

- A password-protected members-only room or a temporary room without the FMN profile, or one
  whose owner did not choose it (R14 and R15 are opt-in under the profile).
- Revoking moderator status by a room moderator (R13), which XEP-0045's ranks refuse.
- Telling a requester that their membership request was denied, and merging repeated requests:
  each submitted form asks the owners again (R12).
- Visit-only roles. XEP-0045 grants voice and moderator status for the current visit; here they
  are Rocket.Chat state and last until changed.
- Configuration fields beyond R11's: maximum occupants, history, who may invite or change the
  subject, and the rest of `muc#roomconfig`. They are left off the form.
- An alternate venue on destroy (XEP-0045 §10.9 `jid`): occupants are told the room is gone, not
  where to go.

## Known defects

None.

## Open questions

None. Q1 to Q4 and the two room types are answered by R9, R13, R12, R4, R14 and R15. Decided by
the PM on 2026-12-07 (DEVELOPMENT-PLAN.md D2–D5, D13). R16 covering open rooms as well as
members-only ones was decided by the PM on 2026-12-10 (D31).

## References

- XEP-0045 §6.4 (room features), §7.2.3, §7.2.6, §7.4, §7.10, §8, §9, §10, and its `muc#register` form.
- FMN Spiral 6 Service Instructions for Text-based Collaboration v6.0.0: PRF-2, SREQ-133 to 146,
  605.
- Native [hosted-muc](../../specs/hosted-muc.md) spec R1, R2, R4, R8 and its out-of-scope list,
  which this spec changes without editing.
