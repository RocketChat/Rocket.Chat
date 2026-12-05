---
status: partial
standards: [XEP-0045]
code: [src/muc/MucRoom.ts, src/muc/stanzas.ts, src/muc/standing.ts, src/muc/admin.ts, src/muc/owner.ts, src/muc/MucService.ts, src/iq/disco.ts, src/config.ts, src/XMPPServer.ts, src/service/XMPPServerService.ts, src/service/helpers/roomStanding.ts, ../../../packages/core-typings/src/IRoom.ts, ../../../apps/meteor/ee/server/hooks/xmpp/index.ts, ../../../apps/meteor/client/navbar/NavBarPagesGroup/actions/CreateChannelModal.tsx, ../../../packages/core-services/src/types/IRoomService.ts, ../../../apps/meteor/server/services/room/service.ts]
tests: [src/muc/standing.spec.ts, src/muc/admin.spec.ts, src/muc/owner.spec.ts, src/service/roomStanding.spec.ts, src/service/roomAdmin.spec.ts, src/service/roomOwner.spec.ts, tests/end-to-end/hosted-muc.spec.ts]
---

# Spec: Managed rooms

## Summary

A hosted room tells XMPP users what kind of room it is, and what each occupant may do in it, from
its Rocket.Chat settings and roles: public or hidden, open or members-only, protected by a password
or not, moderated or not, and who may see occupants' real JIDs. Owners, admins and moderators on
other servers can manage the room from their XMPP client, with the same rights Rocket.Chat gives
their account in the room.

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
  `muc_nonanonymous` or `muc_semianonymous` as R4 decides; and always `muc_persistent`, since a
  Rocket.Chat room outlives its occupants.
- **R2** A join to a room with a join code MUST carry `<password/>` equal to the code, unless the
  joiner is already a member of the Rocket.Chat room. Otherwise it MUST be refused with
  `not-authorized` (XEP-0045 §7.2.6). The code never leaves Rocket.Chat.
- **R3** A hosted room MAY be read-only. In a read-only room only owners, admins and members
  given voice may speak (R6). Creating an XMPP federated room that is read-only MUST be allowed;
  one that is Matrix federated, encrypted or broadcast stays refused.
- **R4** A room is non-anonymous unless it is set to show real JIDs to moderators only. In a
  non-anonymous room every occupant's presence MUST carry their real JID, and each joiner's own
  presence MUST carry status code 100 (XEP-0045 §7.2.3, SREQ-135). In a semi-anonymous room an
  occupant's real JID MUST be sent only to moderators (SREQ-136).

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
    unmute, and a ban, membership or the owner or moderator role. Making a moderator makes an
    admin (Q1).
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
- **R11** Owners MUST be able to read and submit the room configuration form (XEP-0045 §10.2) and
  to destroy the room (§10.9, SREQ-146). Anyone else MUST get `forbidden`.
  - The form shows the room's name, description, type (public and open, or hidden and
    members-only), password protection, moderation and who sees real JIDs, from Rocket.Chat. It
    MUST NOT carry the password (R2); an empty password field keeps the current one.
  - A submitted form MUST be made in Rocket.Chat as the owner's account, so Rocket.Chat's
    permissions also decide: a refusal there is answered `not-allowed`. Only the fields it carries
    change; a field this room does not offer is ignored.
  - A form MUST be refused with `not-acceptable` when it makes a room both public and
    members-only, temporary, password protected without a password, or gives a password to a
    room that is not public.
  - A destroy MUST delete the Rocket.Chat room as the owner's account. Each remote occupant then
    receives their own unavailable presence carrying `<destroy/>` and the owner's reason.
  - A room deleted in Rocket.Chat closes the same way, without a reason.

**Planned (part 4)**

- **R12** A user MUST be able to request membership of a members-only room (XEP-0045 §7.10,
  SREQ-134). How the request reaches the room's owners is Q3.

## Design

`src/muc/standing.ts` holds the XEP-0045 rules: the role an affiliation and voice give, and
whether an occupant may see another's real JID. The room keeps each occupant's affiliation and
role, and a room description (`password`, `moderated`, `whois`) the service registers with it.

The service reads an occupant's standing from their subscription and the room: subscription
roles, `muted` and, for a read-only room, `unmuted`. It registers each room again when the room
changes (`watch.rooms`) and gives the core the standing of the member whose subscription changed
(`watch.subscriptions`); the room sends presence only for an occupant whose standing changed.

Who sees real JIDs is kept on the room as `xmppFederation.whois` (`anyone` or `moderators`),
absent meaning `anyone`. Rocket.Chat has no screen to set it; R11's configuration form does.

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

- Room types Rocket.Chat cannot express: a password-protected private group (Rocket.Chat join
  codes apply to public channels), and a temporary room.
- Visit-only roles. XEP-0045 grants voice and moderator status for the current visit; here they
  are Rocket.Chat state and last until changed.
- A screen for R4's setting, until a design exists.
- Configuration fields beyond R11's: maximum occupants, history, who may invite or change the
  subject, and the rest of `muc#roomconfig`. They are left off the form.
- An alternate venue on destroy (XEP-0045 §10.9 `jid`): occupants are told the room is gone, not
  where to go.

## Known defects

None.

## Open questions

- **Q1** Rocket.Chat has no visit-only moderator. Granting moderator status from XMPP
  (SREQ-140) makes the occupant an admin, which is the Rocket.Chat moderator role. Is that right,
  or should it be refused?
- **Q2** By default only owners and workspace admins may set Rocket.Chat moderators, so a room
  admin cannot grant moderator status as SREQ-140 asks. Should the FMN profile (WI-6.15) give
  `set-moderator` to room moderators?
- **Q3** Rocket.Chat has no request to join a private group. Should a membership request (R12)
  reach the owners as a direct message from the room, a notification, or a new kind of request?
- **Q4** Should the setting behind R4 get a screen in the room's edit panel?

## References

- XEP-0045 §6.4 (room features), §7.2.3, §7.2.6, §7.4, §7.10, §8, §9, §10.
- FMN Spiral 6 Service Instructions for Text-based Collaboration v6.0.0: PRF-2, SREQ-133 to 146,
  605.
- Native [hosted-muc](../../specs/hosted-muc.md) spec R1, R2, R4 and its out-of-scope list, which
  this spec changes without editing.
