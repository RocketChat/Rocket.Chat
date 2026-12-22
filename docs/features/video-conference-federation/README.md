# Video conferences in federated rooms (MatrixRTC)

> **Status: proof of concept.** Rocket.Chat ↔ Rocket.Chat first; the wire formats are the ones Element Call,
> matrix-js-sdk, Synapse and lk-jwt-service use, so other Matrix servers and clients can join later. The exact
> event and endpoint formats are in [protocol.md](protocol.md).

A LiveKit call in a federated room is one **MatrixRTC session** shared by every homeserver in the room. Rocket.Chat
is a homeserver: it announces in the room, on behalf of its users, who is in the call, and reads the same
announcements from other servers. Rocket.Chat users never speak the Matrix client-server API; the server does it
for them.

## Media: one SFU per homeserver

Every member publishes on **their own homeserver's SFU** and watches the members of other homeservers on theirs
(Element Call's "multi-SFU"):

```
 rc1 users ──publish──▶ livekit1 ◀──subscribe── rc2 users
 rc2 users ──publish──▶ livekit2 ◀──subscribe── rc1 users
```

- Nothing relays media between servers. A Rocket.Chat client opens one LiveKit connection to its own server's SFU
  (publish and subscribe) and one subscribe-only connection per other SFU that has members in the call.
- On every SFU the session uses the same LiveKit room, `liveKitRoomAliasFor(matrixRoomId, slotId)`
  (`src/matrixrtc/derive.ts` in `@rocket.chat/federation-matrix`). The slot is `m.call#ROOM`: one call per room.
- Every call in a room therefore meets in the same LiveKit room. When a federated call ends or expires, this server
  closes that room on its own SFU (LiveKit's `RoomService/DeleteRoom`), disconnecting anyone still in it, unless the
  next call of the session already holds it by then. A failure to close it is logged and never holds up the ending.
- A member publishes under a **LiveKit identity derived from their membership**, which is how every client maps a
  track to a member. A non-federated call keeps `mc-<callId>` and identity `user._id`.

## Signalling: memberships in the Matrix room

Matrix clients are mid-migration, and each generation announces memberships, names SFUs and derives LiveKit
identities differently. `Federation_Service_MatrixRTC_Mode` picks the profile this server **announces** in; every
profile is always **read**:

| Profile                   | Membership                                                  | Transport announced   | Identity published as | How others get a token for our SFU               |
| ------------------------- | ----------------------------------------------------------- | --------------------- | --------------------- | ------------------------------------------------ |
| `compatibility` (default) | state `org.matrix.msc3401.call.member`, one per device      | `livekit_service_url` | `@user:server:DEVICE` | OpenID at our lk-jwt-service-compatible endpoint |
| `matrix_2_0`              | sticky `m.rtc.member` (MSC4354), fresh `member.id` per join | `livekit_service_url` | `@user:server:DEVICE` | OpenID at our lk-jwt-service-compatible endpoint |

These are what Element Call 0.27 and later do in its two modes, and both work with it and between Rocket.Chat
servers. Element Call 0.26 and earlier announce `matrix_2_0` memberships under `org.matrix.msc4143.rtc.member`, in
an older content shape, and read nothing else: this server still reads those, but they never see its `matrix_2_0`
members, so calls with them need `compatibility`
([protocol §0](protocol.md#0-sources-and-generations), [§2](protocol.md#2-membership-in-matrix_2_0-mode)).

Homeserver-issued tokens (MSC4195) are not supported. This server never names its SFU by its address (`url`) alone,
and a membership that does is not read, so its member stays out of the call here: watching that SFU takes a token
from the member's homeserver, which no deployed Element Call asks for either
([protocol §4.1](protocol.md#41-what-element-expects-per-generation), [§5](protocol.md#5-token-issuance)).

Reading a remote membership yields every identity its sender may publish as (`livekitIdentity` plus
`livekitIdentityAliases`), since the same membership maps to different identities in different client generations.

Rings are `org.matrix.msc4075.rtc.notification` and declines `org.matrix.msc4310.rtc.decline`. A ring goes out in its
caller's membership's form: sticky beside a `matrix_2_0` membership, as Element Call sends it, and a plain timeline
event beside a `compatibility` one. A decline follows the profile this server announces in. Sticky ones are read as
the timeline events they also are. A ring relates (`m.reference`) to the caller's membership event and mentions the
callee.

## Data model

- **`IMatrixRTCMembership`** (`rocketchat_matrix_rtc_memberships`): one device's presence in one session, local or
  remote. It holds the member's transport (their SFU's token service), their LiveKit identity, their homeserver,
  the event that announced them and when the membership stops counting (`expiresAt`). A user is in a federated call
  while any of their memberships counts. Its `mode` says which form announced it: a `compatibility` membership is
  keyed by its `stateKey`, a `matrix_2_0` one by its `memberId`, the sticky key. A local one may also be a claim a
  join has yet to announce (`pending`), or carry the turn an instance took to announce it again (`refreshingUntil`)
  or to announce its leave (`leavingUntil`).
- **`IVideoConference.federation`** `{ mrid, slotId }`: the session a conference mirrors.
- **`IVideoConferenceUser.federation`** `{ serverName, transport, livekitIdentity, local }`: where a roster member
  publishes, taken from their latest membership. This is what a client uses to know which connection carries whose
  media.

Remote members are on the roster as the federated users that stand for them (`IUserNativeFederated`), like members
of a federated room.

## Session ↔ conference

- A conference in a federated room mirrors the room's session for as long as **any** membership, local or remote,
  counts. When the last one goes, the conference ends as any conference does when it empties.
- A membership arriving for a session with no running conference here starts one. The conference is created
  by the remote member, with the usual call message in the room.
- Starting a call in a federated room where a conference already mirrors the session returns that conference. A
  session has one running conference whichever instance creates it: the database refuses a second, and the instance
  it refused uses the one that won, as a start or as a member arriving from another server. A conference whose ending
  left it a running status, which only an app can do, is given the ended one when it gets in the way.
  Starting one needs `Federation_Service_MatrixRTC_Enabled` and the LiveKit provider; otherwise the refusal
  (`error-videoconf-federation-*`) is what the start endpoint answers.
- A call message (`t: 'videoconf'`) is not sent to Matrix. Other servers learn of the call from the memberships,
  and Matrix clients show their own call banner.
- Only users joined to the room can be in its call: being in it means being in the room's MatrixRTC session, which
  only the room's members can announce themselves in or get tokens from other servers' SFUs for. Starting, joining
  or declining a call, adding people to it (`video-conference.add-participants`), and asking for its call
  configuration, a token for another server's SFU, or to send a hand or reaction, refuse anyone who is not
  (`error-videoconf-federation-non-member`); an add refuses the whole request, and an invitation to the room is not
  enough. A ring from another server rings only this server's users joined to the room. A direct call's other side
  is the DM's other member, and is put on the roster as in any direct call. The call window offers no "Add people" in
  a federated call: the people its picker offers are the ones outside the room.
- Since the call message stays here, the call's chat is the **room**, never a thread off that message, whatever
  `VideoConf_Persistent_Chat_Mode` says. A federated call gets no discussion either: a discussion would exist only on
  this server, so sharing the chat by moving it to one is refused (`error-videoconf-federated-discussion`).
- Presence of local members still comes from their leases (heartbeat). Presence of remote members comes from their
  memberships: a leave or the membership expiring. The lease sweep leaves remote members alone; the presence cron
  re-syncs the sessions of expired remote memberships, and only then removes them, so a session that fails to sync
  is tried again on the next run. A remote member is marked present and as another server's in one write.
- When the lease sweep withdraws the last local member, it reads the roster again before ending the call: a remote
  member may have arrived meanwhile. Whether a federated call is empty is decided in its session's turn, the one
  arrivals from other servers take, and a remote membership still counting in the session counts as someone present
  even before it reaches the roster. What a room says about other servers' members is recorded in that same turn, so
  an ending never contradicts a membership that arrived while it was being decided: the member arrives after it, in a
  call of their own. The ending itself is one write that requires nobody present, so a member joining here while it
  is decided keeps the call going; a join that lands after the call ended is refused. A call ends here even when the
  other servers could not be told.
- The presence cron also ends a federated call everyone left more than the grace period ago. Its ending was due when
  the last member left, and is lost if the server stopped before then; a call nobody is in would otherwise be the one
  the next start in the room joins. Who left when is read again in the session's turn, so a member who came back
  and left again since the cron read the call gets the full grace period.
- A remote member who leaves keeps their roster `federation` entry, with `leftAt` set, so clients can tell which SFU
  connection to close.

## Outbound (this server's users)

- **Join**: the first `join`, `callConfig` or `federatedToken` for a local user creates their membership. A client
  joining a call that already has remote members asks for their SFU straight away, possibly before its join is
  announced, so the token request announces it too. That means a device id
  generated for the join, a fresh member id and this server's SFU as the transport. The membership is announced in
  the mode's form: a `call.member` state event in `compatibility`, a sticky `m.rtc.member` in `matrix_2_0`. Repeated
  calls return the same membership. (`FederationMatrix.joinRTCSession`)
- **One membership per user and conference**, on any number of instances and in either mode: a join first claims the
  membership, in the form it is about to announce, and only the join whose claim stands announces it. A claim counts
  as nobody's membership. A join on another instance meanwhile waits up to ten seconds for that announcement, and
  fails if it does not come; the next heartbeat or token request tries again. A claim lapses after 30 seconds, so an
  instance that stopped while announcing does not keep its member out, and a join whose announcement failed gives its
  claim up at once.
- **Refresh**: each heartbeat (`renewPresence`) re-announces a membership due to expire within 10 minutes, and
  recreates one a sweep removed. A membership is refreshed in the form it was announced in, whatever the mode is now.
  One instance at a time refreshes a membership, from the announcement it read; the others keep the one that still
  counts. A refresh's turn lapses like a claim. A member still being rung is not announced by a heartbeat: only
  arriving does. Sticky memberships last an hour and are sent again as they were; compatibility memberships carry
  `expires`, and their content changes on every refresh, since identical state would be a no-op. A raised hand moves
  to the event that announced the membership again.
- **Late joiners**: a server that joins the room mid-call reads this server's compatibility memberships from the room
  state, and receives its unexpired sticky memberships from the SDK (MSC4354), since nothing else would tell it for up
  to an hour.
- **Leave**: leaving, or the lease running out, sends the leave form and removes the membership. This server plays
  the role Matrix clients give to delayed events: it knows when its user is gone. A leave first takes the turn to
  announce it, so leaves on two instances send one, and no refresh announces the membership again from then on. The
  membership counts until its leave is out: a token request racing the hang-up finds it rather than announcing the
  member again. A leave also withdraws a claim; the join announcing it then takes its announcement back, and so does a
  refresh that finds its membership gone or leaving.
- **Ring**: a call in a federated DM rings the remote callee with an `rtc.notification` (`ring`) that mentions them
  and relates to the caller's membership. (`FederationMatrix.notifyRTCSession`)
- **Decline**: a local user turning down a remote ring sends `rtc.decline` relating to that notification.
  (`FederationMatrix.declineRTCSession`)

## Inbound (other servers' members)

The federation SDK emits `homeserver.matrix.event` for every accepted event; the MatrixRTC handler takes the
membership, notification and decline types.

- A membership event does not update one row: it triggers a **rebuild of the room's remote memberships** from the
  room's current state (`call.member`) and its unexpired sticky events, keeping the current entry per sender and
  sticky key as matrix-js-sdk does. Arrival order therefore doesn't matter, and the same rebuild runs at startup for
  rooms with calls. Rebuilds are queued and coalesced per room. A room's events reach one instance at a time, in
  order, while the federation SDK holds the room's processing lock, so instances do not race each other over them.
- A membership counts only when its sender is on another server, is joined to the room, is in slot `m.call#ROOM`
  and has not expired. Its expiry is the sender's, but never more than two expiry periods past the event, counted from
  when it arrived if it claims to be from the future. Each remote row carries every identity the sender may publish as
  (§4.1 of the protocol).
- The session's conference is then found or started, and roster entries are joined or left.
- A live `ring` rings the local users it mentions (or every local member of a DM when it mentions the room),
  through the existing ring path. Only local users joined to the room are rung, since being rung makes them members
  of the conference; an invited user is not. The conference is found through the caller's membership, which must
  still count: the one the ring relates to, or else the caller's latest. The ring is remembered on that membership so
  a local decline can answer it.
- The catch-up when calls come on looks only at rooms with a recorded remote membership or a running federated
  conference. A call another server started in an otherwise idle room while calls were off here is not found until
  one of its members' memberships changes. The catch-up is tried up to three times, waiting longer each time, and
  keeps the rooms that did not fail. Calls turned back on during a catch-up start one more once it ends. A rebuild that a membership event
  started is not retried when it fails: it is logged, and the room is rebuilt again on its next membership event.

## Tokens

| Who         | For which SFU    | How                                                                                                                                                                                    |
| ----------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local user  | this server's    | `video-conference.callConfig`: publish + subscribe, identity from their membership, `federation` block in the answer                                                                   |
| Local user  | another server's | `video-conference.federatedToken` → this server fetches it (`FederationMatrix.getRemoteLiveKitToken`): with an OpenID token from this server at the membership's `livekit_service_url` |
| Remote user | this server's    | OpenID at this server's lk-jwt-service-compatible endpoint, checked through `/_matrix/federation/v1/openid/userinfo`                                                                   |

Endpoints this server serves for other servers' members:

| Path                                                               | Auth                          | For                                                                            |
| ------------------------------------------------------------------ | ----------------------------- | ------------------------------------------------------------------------------ |
| `GET /_matrix/federation/v1/openid/userinfo`                       | none (token in the query)     | vouching for this server's users                                               |
| `POST /matrixrtc/livekit-jwt/{get_token,sfu/get}`, `GET …/healthz` | OpenID in the body, CORS open | lk-jwt-service clients: `compatibility` and `matrix_2_0` members, Element Call |

`/matrixrtc/livekit-jwt` is the `livekit_service_url` this server announces. Unlike lk-jwt-service, its OpenID
endpoints also require the member to be joined to the room. That is checked before the token's homeserver is asked
about it, so an unauthenticated request can only make this server ask a homeserver with someone in the room:
`/get_token` needs the claimed member to be joined, on the token's homeserver; `/sfu/get`, which names no member,
needs the token's homeserver to have someone joined. The member the token stands for is then checked again.

Both refuse an OpenID token this server issued (403 `M_FORBIDDEN`), before anything else is checked. This server's
users get their tokens from `video-conference.callConfig`, never through this endpoint, so such a token can only be
one handed to another server's token service, presented back here. `/get_token` also refuses a slot other than
`m.call#ROOM`, the only call this server runs, whether or not the member announced one.

When `Federation_Service_Allow_List` is set, both also refuse a token from a homeserver not on it (403
`M_FORBIDDEN`), before asking that homeserver about it: its users reach this SFU no more than its requests reach the
federation API.

OpenID tokens this server issues last an hour, as Synapse's do. They are kept, by their hash only, in the database,
so whichever instance another server's token service reaches answers userinfo for them. Refusing them here keeps the token service that
received one from using it on this server. It can still present it, within the hour, to a third server's token
service for a call this user is joined to there, as with any homeserver Element Call runs against.

LiveKit tokens this server mints for a federated call, its own users' and other servers' members', last ten minutes,
not `VideoConf_LiveKit_Token_TTL`: a token must not outlive by much the call whose room the next one reuses. LiveKit
checks it only when connecting; connected clients get fresh tokens from LiveKit and reconnect with them, and a client
that has to start over asks for a new one.

The `livekit_service_url` comes from another server's announcement, and the request carries an OpenID token for one of
this server's users, so this server sends it only:

- over HTTPS, without following a redirect;
- to a host of the member's own homeserver: its server name, the host its `/.well-known/matrix/server` delegates to, or
  a `livekit_service_url` host in its `/.well-known/matrix/client` `org.matrix.msc4143.rtc_foci`. What a homeserver
  publishes is kept for an hour, or five minutes if it did not answer;
- to public addresses only, checked after the name is resolved, and connected to as checked. An address written in the
  URL is checked too.

`video-conference.federatedToken` allows each user 30 requests a minute, enough for one per remote SFU and for
reopened connections, and every address 300 a minute, so many users behind one office NAT can join together.

Tokens for members of other servers are **subscribe-only**. They watch this SFU but never publish on it. They are
not hidden, as MSC4195 requires, so clients tell watchers from members by identity. The member must be joined to
the Matrix room. Token minting stays with the LiveKit provider (`apps/meteor/ee/server/lib/livekit`), reached from
the federation package through `IMatrixRTCLiveKitIssuer`.

## Client

- `callConfig` gives the own SFU and, for a federated call, `federation.serverName`. The roster gives every
  member's `federation` entry.
- The client opens one subscribe-only connection per `(serverName, transport)` of joined remote members, with a
  token from `video-conference.federatedToken`, and closes it when those members are gone. A token that fails is asked
  for again twice (after 1 s and 3 s) before the SFU is reported and dropped until the set of SFUs changes.
- A participant is shown only when their identity matches a roster member's `livekitIdentity` or one of their
  `livekitIdentityAliases` on that connection. Anyone else there watches the SFU from another server. The name and
  avatar come from the roster, not from the identity.
- Hands and reactions of this server's members, and every mute request, go over the data channel of the sender's
  own SFU. Those of other servers' members come from the room instead (see [Hands and
  reactions](#hands-and-reactions)), and what their SFUs' data channels carry is ignored, so nothing shows twice.

## Hands and reactions

They cross homeservers the way Element Call sends them, so Rocket.Chat and Element users see each other's:

|           | Event                      | Content                                                                                        |
| --------- | -------------------------- | ---------------------------------------------------------------------------------------------- |
| Hand up   | `m.reaction`               | `m.relates_to: { rel_type: m.annotation, event_id: <sender's current membership>, key: "🖐️" }` |
| Hand down | `m.room.redaction`         | of that reaction                                                                               |
| Reaction  | `io.element.call.reaction` | `m.relates_to: { rel_type: m.reference, event_id: <sender's current membership> }`, `emoji`    |

- **Out**: in a federated call, the client also posts its hand to `video-conference.hand` and its reactions to
  `video-conference.reaction`, and the server sends them over the member's announced membership. The reaction that
  raised a hand is kept on the membership, which lowering it redacts. A refresh replaces the membership event, so a
  raised hand is raised again on the new one and the old reaction redacted: readers only count a hand on the
  current one. A hand changes only from the state its sender saw, so instances do not raise it twice; a reaction
  that lost is redacted.
- **In**: an event counts only when it relates to a membership of its own sender. A raised hand is kept on the
  remote membership and shown as `handRaisedAt` on the member's roster entry, so a member arriving later sees it. A
  reaction is passed to this server's members in the call over the `video-conference` stream (`<callId>/reaction`),
  and dropped if it arrives over 30 s after it was sent.
- Mute requests stay Rocket.Chat's own: Element Call has no request to mute someone else. A client acts only on a
  request sent by someone in the call.
- While calls in federated rooms are off, the server tells other servers of no new hand and no reaction, but it still
  lowers a raised hand: otherwise other servers would keep showing it. Members on this server's SFU still see each
  other's hands and reactions, which travel over the call itself. Tokens for other servers' SFUs are refused too.

## Settings

| Setting                                | Purpose                                                                                                                                                                                                                                                                                                       |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Federation_Service_MatrixRTC_Enabled` | Allows calls in federated rooms. Public, so the call button can follow it. Also turns on the federation SDK's sticky events (MSC4354), which `@rocket.chat/federation-sdk` keeps off unless asked: every profile reads sticky memberships, and `matrix_2_0` sends its memberships, rings and declines sticky. |
| `Federation_Service_MatrixRTC_Mode`    | `compatibility` or `matrix_2_0`: the profile this server announces memberships in (see [Signalling](#signalling-memberships-in-the-matrix-room)).                                                                                                                                                             |

LiveKit must be configured as for any native call ([native-video-conference](../native-video-conference/README.md)).
Closing a call's room goes through LiveKit's server API at `VideoConf_LiveKit_Api_Url`, or, when it is empty, at
`VideoConf_LiveKit_Url` over HTTP(S). Set it when this server cannot reach LiveKit at the address browsers use, such
as in Docker, where that address is often the container's own localhost; otherwise every close fails and is logged.

A local environment with two Rocket.Chat servers, Synapse and Element, each with its own LiveKit, and a check of
audio and video in calls between them, lives in
[RocketChat/matrix-homeserver-local](https://github.com/RocketChat/matrix-homeserver-local) ("MatrixRTC calls").

## Known limitations (PoC)

- **No end-to-end encryption.** Encrypted Matrix rooms send call keys as Olm to-device messages, and Rocket.Chat
  users have no Matrix devices. Calls work only in unencrypted rooms.
- **One membership per user on the roster.** A user on two devices shows once, with the latest device's transport.
- **Several instances: closing the media room.** Whether a session still has a running conference is read again
  just before its SFU room is closed. A conference another instance starts in the few tens of milliseconds between
  can lose its first member to the close; they have to join again.
- **Several instances: the catch-up.** The rebuild of rooms' remote memberships when calls come on runs on every
  instance, outside the room's processing order. One that read a room before an event another instance just handled
  can drop that event's member, until the room's next membership event.
- **Several instances: a hand raised during a refresh.** A raise that lands while another instance announces the
  membership again is taken back; raising it again works.
- Group calls send no `notification`-type announcement, and Element's room-mention rings outside DMs are ignored.
- This server's SFU must create LiveKit rooms on demand (`room.auto_create`, LiveKit's default), since nothing
  creates them ahead of the first token. This differs from lk-jwt-service, which pre-creates rooms and runs its SFU
  with `room.auto_create: false` (`protocol.md` §5.3).
- A server joining a room mid-call learns of Synapse members only when they refresh (up to an hour): Synapse does
  not push existing sticky events to newly joined servers yet.
- In `compatibility`, rings and declines are plain events, so a server that joins the room after a ring was sent
  never hears it.
- Sticky events that arrive while calls in federated rooms are off are not kept, so after turning them on this
  server learns of `matrix_2_0` members already in a call only when they refresh (up to an hour).
- A homeserver whose token service is on a host it names only through the authenticated `/rtc/transports`, not in
  its `.well-known`, cannot be subscribed to: this server cannot tell that the host is the homeserver's.
- Every homeserver in the local test environment is on a private network, so it sets
  `MATRIXRTC_ALLOW_PRIVATE_TOKEN_SERVICES=true`. That lets token requests go to private addresses; the HTTPS and host
  rules still apply, and the server logs a warning at startup. Never set it in production.
- Mute requests reach only Rocket.Chat clients. A user on two devices has one hand, kept on their latest membership.
- **Announcements this server can lose track of.** It may still be announcing a member to other servers that it
  cannot withdraw, until the membership expires. For a `compatibility` membership that is four hours after it was
  announced, or up to four hours and ten minutes after its last refresh, which adds four hours to an expiry at most ten
  minutes away; for a sticky `matrix_2_0` one, an hour after it was last sent:
  - the membership event was sent but recording it failed, so a later leave does not find it;
  - a join, heartbeat or token request was already on its way when the member left or the call ended, and announced
    the member afterwards;
  - the instance announcing a member's leave stopped before the leave went out, and a later join took that membership
    over, announcing a new device: the old device's membership is never withdrawn.
- A direct call's first ring to another server is lost if announcing the caller failed when they arrived: a later
  heartbeat announces them, but does not ring again.
- A conference whose call message could not be sent is still used, without a message, by the next start or by
  members of other servers joining.
