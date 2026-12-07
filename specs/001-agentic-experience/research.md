# Research: Agent Identity and Access

Phase 0 output for [plan.md](plan.md). Each entry gives the decision, the rationale, and the alternatives. Code references are relative to the repository root.

## Findings that shape every decision

- `IUser.type` is a free `string` (`packages/core-typings/src/IUser.ts:203`). The REST API and the user methods cannot set it (`apps/meteor/server/lib/users/saveUser/saveUser.ts`). Only server code sets `bot`, `app`, and `visitor`.
- The MCP server has no per-caller filter. `listTools()` returns one global list (`apps/meteor/ee/server/api/mcp/server.ts`). Every tool is a loopback call to a REST route with the caller's credential (`dispatch.ts`).
- The MCP server cannot push. `GET /api/v1/mcp` returns `405`, and `initialize` advertises no subscriptions.
- REST auth accepts any login token of the user, with no scope (`apps/meteor/server/api/ApiClass.ts:890-905`, `apps/meteor/server/api/v1/middlewares/authentication.ts:28`).
- `canAccessRoom` runs an OR chain of validators (`packages/authorization/src/canAccessRoom.ts:132-136`). A deny rule must run before the chain.
- `executeSendMessage` resolves a reply to a thread message onto the thread root, and it takes the room from the parent message (`apps/meteor/server/meteor-methods/messages/sendMessage.ts:72-80`).
- REST rate limits are keyed by IP and route, not by user (`ApiClass.ts:~540`). `chat.postMessage` gets the default of 10 calls per 60 s.
- The audit trail is `ServerEvents.createAuditServerEvent(key, data, actor)` with typed keys (`packages/models/src/models/ServerEvents.ts:83`, `packages/core-typings/src/IServerEvent.ts`).
- Core UiKit apps handle block actions on the server (`apps/meteor/server/modules/core-apps/videoconf.module.ts`).
- The MCP loopback call carries the caller's credential and no other marker (`apps/meteor/ee/server/api/mcp/dispatch.ts`). The REST middleware cannot tell it from a direct call by the credential.
- The MCP route requires the `access-mcp` permission, the AI license module, and the `MCP_Enabled` setting (`apps/meteor/ee/server/api/mcp/index.ts:209-229`).
- The DDP `Server` runs a synchronous `CallCheck(session, type, name)` before every method and every subscription (`packages/ddp-server/src/Server.ts:28`). The monolith passes the DDP rate limit there (`apps/meteor/server/lib/realtime/ddpServer.ts`). ddp-streamer passes no check (`ee/apps/ddp-streamer/src/service.ts:37`).
- The room streams check `Authorization.canAccessRoom` on read, and `__my_messages__` checks it on each emit (`packages/streamer/src/notifications.module.ts:141-164,199-223`). The monolith and ddp-streamer share this module.
- The REST `login` route runs Meteor's `login` with a generated connection, not a DDP session (`apps/meteor/server/api/ApiClass.ts:993-1003`). `Accounts.validateLoginAttempt` runs for both.
- ddp-streamer logs a session in through the account service. That service accepts any resume token and does not run `validateLoginAttempt` (`ee/apps/account-service/src/lib/loginViaResume.ts`).
- The `user.forceLogout` event closes the sessions of a user on every instance and in ddp-streamer (`apps/meteor/server/services/realtime/service.ts:17`, `ee/apps/ddp-streamer/src/DDPStreamer.ts:53`).

## D-1: Agent identity

- **Decision**: An agent is an `IUser` with `type: 'agent'`, the protected role `agent`, and an `agent` subdocument for the owner, description, reply mode, and status. The room allow list is the agent membership (D-5). See [data-model.md](data-model.md).
- **Rationale**: DC-1 asks to reuse the user model. The user type is already system-only, so FR-004 needs only a guard on the role assignment. Messages, mentions, avatars, and the user administration components work with no change.
- **Alternatives**: A separate `Agents` collection that points at a bot user. Rejected: two records per agent and a join on every call.

## D-2: Agent credential

- **Decision**: The credential is a personal access token on the agent user, issued by the server at registration. Rotation removes every login token of the agent and adds a new one. Revocation removes every login token.
- **Rationale**: The MCP server already accepts a PAT through `X-User-Id` and `X-Auth-Token`, and it already refuses a session token on POST (`ee/server/api/mcp/index.ts:~92-104`). FR-037 needs no new auth method. One token per agent meets FR-052.
- **Alternatives**: An OAuth token as the agent credential. Rejected: OAuth tokens resolve to the approving human and carry no scope (`docs/features/oauth2-server.md`). RP-2 uses an OAuth token only to authorize the registration (D-8).

## D-3: Effective scope enforcement (FR-015 to FR-017, FR-038, FR-039, FR-043, FR-053)

*Revised 2026-12-07. The first decision mapped every agent REST call to a declared MCP tool, and denied every route outside the tool table. The spec now opens every entry point and drops declared capabilities.*

- **Decision**: Each rule lives at the one place that every entry point already passes through:
  - **Owner cap**: `Authorization.hasPermission`, `hasAllPermission`, and `hasAtLeastOnePermission` (`packages/authorization/src/Authorization.ts`, the private `all` and `atLeastOne`). For a subject whose roles hold `agent`, a permission passes only when the owner also holds it in the same scope. The service reads the owner id with `Agents.findOneAgentOwnerById(id, { projection })`. A missing owner fails every check (D-11). REST, DDP methods, and MCP tools all call these methods, so the cap covers them all.
  - **Room reads**: a pre-check in `canAccessRoom`, before the validator chain, lets an agent reach a room that is not a public channel only as a joined member (D-5). A public channel follows the platform rules (FR-022).
  - **Room joins**: the FR-062 check refuses every add of an agent by an actor without `manage-agents`, the agent itself included (D-19).
  - **Posts and edits**: one agent check in the shared send path, the function that `chat.postMessage`, `chat.sendMessage`, the `sendMessage` method, and the agent endpoints all call. The update path (`chat.update`, the `updateMessage` method) keeps `agent: true`. For an agent sender, it refuses a room off the allow list with `error-agent-room-not-allowed`, counts the post against FR-050, and sets `agent: true` on the message (D-7). V-14 confirms that every send path reaches it.
  - **Suspension and license**: `agentGuard` in the REST auth middleware refuses a suspended agent with `error-agent-suspended` and an unlicensed workspace with `error-agent-unlicensed`. It also applies the call cap (RQ-3). `canAgentLogIn` applies the same two rules to DDP (D-13), and each change to them ends the agent DDP sessions (D-16).
  - **MCP tool list**: `tools/list` shows an agent each tool whose route `permissionsRequired` passes the capped check. Tools under `agents.*` show to agents only (D-4).
- **Rationale**: Every endpoint already calls the permission and room checks, so a rule there covers REST, DDP, and MCP with no route table. A change to the roles, the owner, or the membership applies on the next check (FR-016). The agent role holds no management permission, so FR-043 holds through the role.
- **Limits**:
  - An endpoint with no permission check is open to every agent, as to every user. The spec accepts this until the platform policy layer.
  - Code that checks a role by name (`hasRole`, `hasAnyRole`, `roles.includes`) skips the owner cap (SH-012). No such check names `agent`, so it matters only when an admin gives an agent another global role by hand. Deferred 2026-12-07.
- **Alternatives**:
  - The route table with deny by default. Rejected by the 2026-12-07 clarification: access control for agents waits for a platform-wide policy layer, not a table per route.
  - The owner cap in the REST middleware. Rejected: DDP methods skip it.

## D-4: MCP tool list for agents

*Revised 2026-12-07. The agent tool table (`AGENT_TOOLS`) is gone.*

- **Decision**: The catalog keeps no agent table. For an agent, `listTools(auth)` keeps each tool whose route lists `permissionsRequired` that the agent passes under the owner cap, and each tool whose route lists none. The `agents.*` tools show to agents only. A human sees the catalog as before.
- A `tools/call` runs the REST route as before. The route checks apply, so a tool off the list fails like its route.
- **Rationale**: The route already declares its permissions. The list and the call then agree with no second source.
- **Verify**: V-12.



## D-5: Room allow list and membership (FR-020 to FR-022, FR-061)

*Revised 2026-11-24. The first decision kept `agent.allowedRoomIds` next to the membership. FR-061 forbids a separate list.*

- **Decision**: The room allow list is the set of rooms where the agent holds a subscription whose `status` is not `INVITED`. No field on the user stores it.
  - The room check reads `Subscriptions.findOneByRoomIdAndUserId(rid, agentId, { projection: { status: 1 } })`. A missing subscription or an `INVITED` one fails the check. A direct message passes the same check, so the direct message rule needs no special case.
  - `agents.update` takes the wanted room set. It calls `addUserToRoom` with the admin as the inviter for each added room, and `removeUserFromRoom` with the admin as `byUser` for each removed room.
  - `agents.messages`, `agents.me`, and the DDP checks read the rooms from the agent subscriptions.
  - Room deletion needs no cleanup: it removes the subscriptions.
- **Rationale**: One source of truth. `chat.search` and the subscription tools already stay inside the membership. An admin can also add an agent through the existing member list, under D-19.
- **Alternatives**: Keep a list next to the membership and sync the two. Rejected by FR-061: every add path outside `agents.update` would make the two disagree.

## D-6: Reply placement (FR-026 to FR-028)

- **Decision**: An agent posts through two endpoints only:
  - `agents.reply` takes a message id. It posts into the thread of that message, or into the conversation in a direct message, or into the main timeline when threads are disabled.
  - `agents.post` takes a room id. It accepts only agents in autonomous mode.
- The generic send endpoints stay open to agents (FR-053). They place a message where the agent asks. The shared send path still applies the allow list, the post limit, and the badge flag (D-3). The block check waits (SH-016).
- **Rationale**: On the agent endpoints, the server picks the place, so SC-007 holds no matter what the harness sends. `executeSendMessage` already resolves a thread message onto its root.

## D-7: Agent badge (FR-001 to FR-006)

- **Decision**:
  - The shared send path sets `agent: true` on every message an agent posts (D-3). The message header renders an agent badge from that field, next to the existing roles, with an accessible label.
  - The user card, the user info panel, and the Agents page read `type === 'agent'` from the user record.
- **Rationale**: The bot tag reads `message.bot` (`apps/meteor/client/components/message/header/MessageHeaderRoles.tsx:20`). A parallel field keeps the bot tag as is (FR-003) and needs no lookup per message.
- **Alternatives**: A client lookup of the sender type. Rejected: one query per message author.

## D-8: Registration paths

*Revised 2026-12-04. The spec ships RP-5 only. The 2026-11-19 decision shipped RP-1, RP-2, and RP-7, with RP-5 after F-4.*

| Path | Decision | Reason |
|------|----------|--------|
| RP-5 Admin form | Ships (F-12) | The only path in this iteration (FR-007). `agents.register` backs the form. It accepts a PAT, but only from a caller with `register-agents` and `manage-agents`, so a direct call follows the form rules (decided 2026-12-04, narrowed 2026-12-07, FR-058). The form on the Agents page calls `agents.register` with the picked owner. Every agent gets the `agent` role (SH-009). |
| RP-1 MCP tool | Next iteration (SH-005) | The catalog gets no `post_agents_register` tool, so no MCP client can register an agent. |
| RP-7 REST | Next iteration (SH-005) | A supported REST registration flow for developers with no MCP client. The form's endpoint accepting a PAT is not this path. |
| RP-2 OAuth consent | Next iteration (SH-005) | REST accepts no OAuth Bearer token, and the catalog has no registration tool, so an OAuth token cannot register an agent. FR-056 waits with it. |
| RP-3 Registration token | Next iteration (SH-005) | A new model and two endpoints. |
| RP-4 Pending self-registration | Next iteration (SH-005) | It needs a public, unauthenticated endpoint with abuse limits. |
| RP-6 Apps Engine | Next iteration (SH-005) | The users bridge creates `bot` and `app` users but has no credential flow. |

The 2026-11-19 RP-2 flow and its token revocation (FR-056) stay valid for the next iteration. The two model methods it needs, `OAuthAccessTokens.deleteByClientIdAndUserId` and `OAuthRefreshTokens.deleteByClientIdAndUserId`, wait with it.

## D-9: Approval card (FR-029 to FR-035)

- **Decision**:
  - `agents.approvals.create` stores an `AgentApproval` and posts a message with UiKit blocks from the core app `agent-approval-core`.
  - The core app `blockAction` checks that the clicker is an approver and a room member (FR-031). It then locks the card with one atomic model update that matches `state: 'pending'` and an unexpired `expiresAt` (FR-032), and it updates the message blocks.
  - A cron job marks expired cards every minute and updates their messages (FR-033).
  - Decisions reach the agent through `agents.messages` events and `agents.approvals.info` (FR-034).
- **Rationale**: Core UiKit apps already run block actions on the server (`videoconf.module.ts`). The atomic update makes the first decision win.

## D-10: Reply mode filter (FR-024, FR-025)

- **Decision**: `agents.messages` reads new messages in the allowed rooms and the agent direct messages with a new model method. The query uses the existing `{ rid, ts, _updatedAt }` index. The endpoint keeps:
  - every message in a direct message,
  - in mention mode, the messages that mention the agent,
  - in ambient and autonomous mode, every message,
  - a message from another agent only when it mentions this agent,
  - no message from the agent itself.

## RQ-1: How does a harness learn of events?

- **Answer**: Two ways ship.
  - The harness polls `get_agents_messages` with a cursor. A poll every 2 s meets FR-049 with a 3 s margin. The response carries messages and approval decisions, filtered by the reply mode.
  - The harness subscribes over DDP (D-16). It gets each message and each edit in the rooms it may read as it happens, with no reply-mode filter. An approval decision reaches it as an edit of the card message.
- FR-054 requires the DDP path, so it adds no work beyond D-16. The poll stays the resync after a broken socket, because DDP has no replay.
- The response may repeat a message near the cursor. The harness removes repeats by `_id`. The server reads from `cursor − 2 s` so that a message with a late `ts` is not lost.
- Load: 10 agents that poll every 2 s make 5 indexed reads per second.
- **Alternatives**:
  - MCP notifications. They need a server-initiated SSE stream, which the transport does not offer. A-1 sizes a long poll instead.
  - Webhooks. They need an outbound HTTP client, retries, and URL validation.
  - A pub/sub channel. It needs a new transport.
- These go to the next iteration (SH-006). A harness that speaks only MCP still polls.

## RQ-2: Can the platform detect one credential shared by two harness instances?

- **Answer**: Partly, at low cost. The guard can record the client IP and the `User-Agent` of each call. A switch between two values inside a short window flags a shared credential.
- Blocking needs a session concept. The MCP transport is stateless and issues no session id, so the platform cannot block a second instance today.
- The cost of detection is one small write per call. That write can be sampled.
- **Feeds**: SH-002. No change in this iteration.

## RQ-3: Do the inherited REST rate limits meet FR-050 and FR-051?

- **Answer**: No.
  - The REST limits are keyed by IP. Many agents behind one IP share one bucket.
  - `chat.postMessage` allows 10 calls per minute, which is below 60.
  - The MCP endpoint allows 60 requests per minute. A harness that polls and posts needs more.
- **Decision**:
  - *Revised 2026-12-07.* The agent role does not hold `api-bypass-rate-limit`, so every route outside the agent endpoints keeps the platform IP limits (FR-051). For an agent caller only, the `agents.*` routes and the MCP route use a per-agent limit instead, keyed by the authenticated user id: 60 calls per minute for `agents.messages` (a 2 s poll), and 120 per minute for the MCP route, which carries the poll and the posts. Human callers of the MCP route keep its IP limit, so many human accounts behind one IP do not multiply it. The limiter runs after authentication, so a forged `X-User-Id` cannot pick an agent's bucket. The 60-posts limit (FR-050) still applies on top.
  - *Superseded 2026-12-07:* the role held `api-bypass-rate-limit`, which lifted the IP limits on every route.
  - The shared send path counts the posts of each agent in a fixed one-minute window on the user document, with an atomic model update. Post 61 fails with `error-agent-rate-limited` and a `retryAfter` value (FR-050). The counter lives in MongoDB, so it holds across instances.
  - `agentGuard` also caps the REST and MCP calls of each agent at 300 per minute, in memory per instance (SH-007). DDP methods keep the DDP rate limit. This guard protects FR-051.
  - A start-up burst gets no separate cap. The post limit already bounds it.
- **Verify**: V-17.

## RQ-4: Is one agent role capped by the owner enough?

*Revised 2026-12-07. The first answer relied on per-tool capabilities.*

- **Answer**: Yes, for this iteration.
  - The agent role sets the widest scope. The owner's permissions cap it in each scope (D-3).
  - The room allow list bounds posts, joins, and reads of private rooms.
- Gaps, with no spec change in this iteration:
  - The scope cannot differ per agent, or per room. That needs per-agent roles or the platform policy layer (SH-009).
  - The OAuth path (RP-2) has no token scope. The registration revokes the OAuth token instead, once RP-2 ships (D-8).

## D-11: Owner loss

- **Decision**: When the owner account no longer exists, the agent stays active. The owner cap fails every permission check, so only endpoints with no permission check, such as `agents.me`, answer until an admin sets a new owner.
- **Rationale**: DC-2 forbids a scope beyond the owner's permissions. With no owner, no permission is proven.

## D-12: Suspension (FR-046, FR-047)

- **Decision**: Suspension sets `agent.status: 'suspended'`. `agentGuard` rejects every REST and MCP call by a suspended agent, `canAgentLogIn` rejects its DDP login, and the suspension ends its DDP sessions (D-16). Suspension does not use `active: false`.
- **Rationale**: `setUserActiveStatus` removes the login tokens of an inactive user (`apps/meteor/server/lib/users/setUserActiveStatus.ts:118-123`). Reactivation must restore the same credential (US6, Independent Test).

## D-13: Agent login (FR-019, FR-054)

- **Decision**: One rule, `canAgentLogIn`, decides every agent login. It accepts a login only when all of these hold:
  - the login type is `resume`, with the agent PAT,
  - the connection is a DDP session,
  - the agent is active and not suspended,
  - the workspace holds the AI license module (D-18).
- The monolith runs the rule in `Accounts.validateLoginAttempt`, next to the `app` check (`apps/meteor/server/lib/auth/startup.js:391-395`). It tells a DDP session from the REST `login` route by the connection id, which only a DDP session holds in `server/lib/realtime/sessions.ts`.
- The account service runs the same rule in `loginViaResume` for ddp-streamer.
- **Effect**: The login screen and the REST `login` route refuse an agent, so no session token is ever issued to an agent. A DDP session logs in with the PAT and calls methods and subscriptions under D-3.
- **Side effects of a DDP login (V-6)**:
  - The PAT never expires. Only rotation or revocation ends it (D-2).
  - In the monolith, each login updates `lastLogin` and records a session for the active-user count (SAU).
  - In both deployments, the login sets the agent presence to online.
  - In the monolith, the login result carries an invalid date as `tokenExpires`.
  - The agent counts in the active-user metrics while its harness holds a socket. The plan accepts this.
- **Alternatives**: Refuse every agent login, as before. Rejected: FR-054 requires DDP subscriptions.

## D-15: Every entry point open to agents (FR-053)

*Revised 2026-12-07. The first decision made the MCP server the only entry point, with a per-process dispatch secret. The spec drops that rule.*

- **Decision**: No entry point refuses an agent credential. REST, MCP, and DDP apply the same rules (D-3). The MCP dispatch adds no header, and no dispatch secret exists.
- **Rationale**: Proper access control for agents needs a platform-wide policy layer, not a check of the entry point. The roles, the room membership, and the owner cap bound the agent meanwhile.

## D-16: Agent DDP sessions (FR-054)

*Revised 2026-12-07. The first decision allowed only two room streams and refused every method.*

- **Decision**:
  - A DDP session of an agent calls methods and subscribes like any session. No agent call check exists, and the DDP `Session` needs no user type.
  - The room streams already check `Authorization.canAccessRoom` on read, and `__my_messages__` checks it on each emit. The D-3 pre-check applies there, so a stream delivers only rooms the agent may read.
  - Any change that can narrow the scope broadcasts `user.forceLogout` for the agent: an update, a suspension, a credential rotation or revocation, a deletion, a room removal, an owner change or deletion, an owner role change, and a loss of the AI license module. A change to a permission of the `agent` role broadcasts it for every agent. The harness reconnects, and the new subscriptions pass the checks again.
- **Rationale**: The read check of a stream runs once, at the subscription. A forced logout makes a narrower scope apply at once, without a check on each event. The reply mode does not filter DDP events (FR-054).
- **Limits**: A permission change on a role other than `agent` forces no logout, so open subscriptions keep the old scope until the agent reconnects (SH-015).
- **Alternatives**: An emit check on each event for every stream. Rejected: the cost runs on every message for every subscriber.

## D-17: Audit of agent denials (FR-017)

*Revised 2026-12-07. The first decision audited refused entry points (FR-055, now removed).*

- **Decision**: One response middleware audits agent denials by rule, as the 2026-12-07 clarification asks.
  - In the REST middleware chain, after the route runs, it reads the error code of a failed agent request and maps it to a rule:

    | Error | Rule |
    |-------|------|
    | `error-agent-room-not-allowed` | `room` |
    | `error-agent-suspended` | `suspended` |
    | `error-agent-rate-limited` | `rate` |
    | a permission error on a route with `permissionsRequired` that the agent role passes alone | `owner-cap` |

  - For the `owner-cap` row, the middleware checks the route permissions against the agent roles with no cap. The route failed only through the cap when that check passes.
  - The monolith method wrapper in `apps/meteor/server/lib/realtime/ddpServer.ts` applies the same map to DDP method errors. ddp-streamer forwards methods to the monolith, so the wrapper sees them too (V-13).
  - Before it writes `agent.call.denied`, the middleware claims a slot with one atomic update, `Agents.claimAgentDenialAuditSlot(id, rule, now)`. The update matches only when the last slot for that rule is older than 60 s.
- **Rationale**: Endpoints raise their own errors, so one place that reads the outcome audits every path without a change to each endpoint. The slot lives in MongoDB, so the cap holds across instances.
- **Limits**: An owner-cap denial on a route without `permissionsRequired`, or one that the route turns into an empty result, is not audited.
- **Alternatives**: An audit write in the permission check. Rejected: a `false` there is not always a refusal, for example an optional field.

## D-18: AI license module missing

*Revised 2026-12-07. The first decision tied agents to the MCP server and its enable setting.*

- **Decision**:
  - Without the AI license module, `agentGuard` refuses every agent REST and MCP call, and `canAgentLogIn` refuses every agent DDP login, with `error-agent-unlicensed` (403).
  - `agents.register`, `agents.update`, `agents.suspend`, `agents.reactivate`, and `agents.credential.rotate` refuse with `error-agent-unlicensed` in the same state. `agents.list`, `agents.credential.revoke`, and `agents.delete` do not refuse (FR-060).
  - The Agents page hides the agent-specific controls in the same state.
  - When the license loses the AI module, the server broadcasts `user.forceLogout` for every agent.
  - `MCP_Enabled` gates only the MCP route. With it off, agents lose the MCP tools and keep REST and DDP.
  - The agent users, their messages, and their settings stay.
- **Rationale**: The license gates a licensed feature. The MCP setting serves the MCP route alone (2026-12-07 clarification).

## Checks for the first tasks

These checks confirm an assumption of D-3 to D-17. Each one is a task with a test, ahead of the step that relies on it.

- **V-5**: Retired 2026-12-07 with the dispatch secret (D-15).
- **V-6**: Confirmed by code reading on 2026-11-19. No test proves it yet. Meteor's `resume` login accepts a PAT over DDP, and the account service accepts it too.
  - Meteor finds the token by `hashedToken` only, and it does not check the token type. A PAT has no `when` field, so no expiry applies. The expiry job and the token limit skip PATs too (`packages/models/src/models/Users.ts:1032,1595-1620`). A resume login adds no login token.
  - The two-factor check skips `resume` logins (`apps/meteor/server/lib/2fa/loginHandler.ts:19-21`). The email check runs for `password` logins only (`apps/meteor/server/lib/auth/startup.js:409`).
  - `loginViaResume` checks expiry only for a token with `when` (`ee/apps/account-service/src/lib/loginViaResume.ts:27`). It runs none of the Meteor validators, so `canAgentLogIn` must run there (D-13).
  - The REST `login` route accepts a PAT as `resume` today. D-13 must refuse it for an agent.
  - Proof: an API test logs in with a PAT as `resume` over REST and over DDP, subscribes to a stream, and logs in again with `Accounts_LoginExpiration` set to 1 day. A unit test covers `loginViaResume` with a token that has no `when`.
- **V-7**: A forced logout ends the stream subscriptions of the session at once, in the monolith and in ddp-streamer.
- **V-10**: The web client shows the text and the blocks of a message that carries both, in the room and in a thread. If it hides the text, the agent endpoints add the text as a first `markdown` block (D-20).
- **V-12**: The MCP catalog can read the `permissionsRequired` of the route behind each tool (D-4). If not, the catalog lists the permissions per agent tool.
- **V-13**: ddp-streamer runs DDP methods through the monolith wrapper, so D-17 sees their errors.
- **V-14**: Every send path, including the `sendMessage` method, `chat.postMessage`, `chat.sendMessage`, slash commands, and the agent endpoints, reaches the shared send function that holds the agent check (D-3). A path that skips it gets the check too.
- **V-15**: The owner lookup in the permission check stays within the latency budget of SC-010. If not, the service caches the owner id per agent and clears it on an agent update.
- **V-16**: The lists in D-22 hold every own-account endpoint and method. A task greps for routes and methods that act on `this.userId` with no permission, and adds each credential or profile one to the matching list.
- **V-17**: Resolved by the prerequisite pull request [#42349](https://github.com/RocketChat/Rocket.Chat/pull/42349), which serves MCP tool calls in-process through the REST router. A tool call then reaches its route with the caller's own IP as the socket address, so each route's IP limit counts the real client, not `127.0.0.1` for every MCP caller. Nothing trusts a loopback address. F-2b waits for it. A test with two MCP callers from different IPs checks separate buckets.
- **V-11**: `createRoom` runs the member callbacks before it inserts the room, so a rethrown refusal leaves no empty room behind (D-19). If not, the agent check moves before the insert.

## D-19: Who adds an agent to a room (FR-062 to FR-064)

### Findings

- `addUserToRoom` (`apps/meteor/server/lib/rooms/addUserToRoom.ts:21`) is the shared add path, and it checks no permission. It runs the callback `beforeAddUserToRoom({ user, inviter }, room)` and rethrows its error as a `ClientSafeError`. Invites, slash commands, team adds, joins, invite links, LDAP, SAML, and OAuth group sync, the Slack and IRC bridges, the Apps Engine bridge, and video conferences reach it. Most automated paths pass no inviter.
- `addUserToRoom` ends in `Room.createUserSubscription` (`apps/meteor/server/services/room/service.ts:~297`). Matrix and XMPP federation call that method directly (`ee/packages/xmpp-server/src/service/XMPPServerService.ts:639,719`).
- Paths that skip both:
  - `createRoom` runs the callback per member, but it swallows a refusal and skips the member (`apps/meteor/server/lib/rooms/createRoom.ts:74-77`). Channel, group, discussion, and team creation use it.
  - `addAllUserToRoom` inserts subscriptions directly (`apps/meteor/server/meteor-methods/rooms/addAllUserToRoom.ts:54`).
  - `addUserToDefaultChannels` inserts directly (`apps/meteor/server/lib/rooms/addUserToDefaultChannels.ts:21`). It runs from `Accounts.insertUserDoc`, not from a direct `Users` insert.
  - `createDirectRoom` upserts the subscriptions of a direct message or a group direct message (`apps/meteor/server/lib/rooms/createDirectRoom.ts:137,183`). The creator is `options.creator`.
  - Omnichannel inserts subscriptions for livechat agents only (`apps/meteor/server/lib/omnichannel/Helper.ts:281`).
- Removals: the kick method checks `remove-user` and runs `afterRemoveFromRoom` with `userWhoRemoved` (`apps/meteor/server/meteor-methods/rooms/removeUserFromRoom.ts:18,110`). `removeUserFromRoom` runs `afterLeaveRoom` with `kicker`. Room deletion removes every subscription with no per-user callback (`apps/meteor/server/lib/rooms/deleteRoom.ts:14`).
- `IServerEvents` has no membership key.

### Decision

- **Rule**: `canAddAgentToRoom(actor)` returns `true` only when the actor is a user who holds `manage-agents`. No actor, a system actor, and an app actor fail. A refusal throws `error-agent-add-not-allowed` (403) with `details.permission: 'manage-agents'`, `details.agentId`, and `details.roomId`, and writes `agent.room.add.refused`.
- **Shared path**: a `beforeAddUserToRoom` callback applies the rule when the user type is `agent`. Every `addUserToRoom` caller gets the refusal and its error.
- **Backstop**: `Room.createUserSubscription` refuses an agent unless the caller passes `agentAddAuthorized: true`. Only `addUserToRoom` passes it, after the callback. The federation paths therefore refuse an agent with no change of their own.
- **Bypassing paths**:
  - `createRoom` rethrows `error-agent-add-not-allowed` instead of skipping the member, before it inserts the room. The creation fails with the error, so the user sees the permission name. Other member refusals keep today's skip.
  - `createDirectRoom` applies the rule to a group direct message that holds an agent, with `options.creator` as the actor. A one-to-one direct message with an agent stays under FR-023. Confirmed 2026-12-07. The `agent` role does not hold `create-d`, so an agent starts no direct message by default.
  - `addAllUserToRoom` and `addUserToDefaultChannels` skip agents. Neither has an actor, so neither can add one. This also answers PQ-1 for every later default channel join.
  - Omnichannel needs no check: the agent role holds no livechat permission, and the role guard (D-14) blocks one.
- **Audit**: `agentRoomMembership.ts` writes `agent.room.added` from `afterAddedToRoom` and `afterCreateRoom`, and from `afterCreateDirectRoom` for a group direct message. It writes `agent.room.removed` from `afterLeaveRoom`, `afterRemoveFromRoom`, and `deleteRoom`, which reads the agent members before it removes the subscriptions. Each entry holds the actor, the agent, the room, and the path.
- **Removal**: a removal needs only the existing member removal rules (FR-063). Each removal of an agent broadcasts `user.forceLogout` for the agent (D-16), so its DDP subscriptions end at once.

### Rationale

- No single choke point exists. The callback covers the many callers with one check. The backstop covers the callers that skip `addUserToRoom`. An explicit check covers each remaining insert.
- The rule denies by default: a path with no actor cannot add an agent, which meets the edge case for automated joins.

### Alternatives

- A check in the `Subscriptions` model insert. Rejected: a model holds no business logic, it has no actor, and the direct message upsert does not use the insert methods.
- A granular permission to add agents. Out of scope in the spec.

## D-20: UiKit blocks in agent messages (FR-057, RQ-5)

*Deferred 2026-12-07: the block check below moves to the next iteration (SH-016). Agent messages accept any block the platform accepts.*

### Findings

- `chat.sendMessage` accepts `blocks` from any user. `assertValidMessageBlocks` checks only depth and ids (`apps/meteor/server/api/lib/assertValidMessageBlocks.ts:25-47`). `reportInvalidBlocks` runs `validateLayoutBlocks` from `@rocket.chat/ui-kit`, but it throws only when `UiKit_Reject_Invalid_Blocks` is on, and the default is off (`apps/meteor/server/lib/uikit/reportInvalidBlocks.ts`, `apps/meteor/ee/server/startup/apps.ts:33`).
- `validateLayoutBlocks` returns `{ path, expected }` per error (`packages/ui-kit/src/blocks/validateLayoutBlocks.ts:13-29`). No predicate for "non-interactive" exists. The message surface accepts `actions` and `input`, and several other block types can carry elements that send block actions.
- The web client renders `message.blocks` for any sender (`apps/meteor/client/components/message/variants/room/RoomMessageContent.tsx:87-88`). With blocks and no `md`, it hides the text (line 64).
- The MCP server derives each tool input schema from the rest-typings schema, and it keeps only the first branch of a `oneOf` or `anyOf` (`apps/meteor/ee/server/api/mcp/catalog.ts:173-208`). It supports tools only: no resources and no prompts (`server.ts:104,155`).
- A REST error body reaches the agent as JSON text, `details` included (`server.ts:136-143`). An ajv error becomes `error-invalid-params` with no `details` (`apps/meteor/server/api/ApiClass.ts:817`).

### Decision

- `agents.reply` and `agents.post` take an optional `blocks` array. `agents.approvals.create` keeps its platform blocks.
- `validateAgentBlocks(blocks)` runs in the shared send path for every agent message, on every send path, whatever the setting (D-3):
  - An allow list of block types: `section`, `context`, `divider`, `header`, `image`, and `markdown`.
  - An allow list of element types inside them: `plain_text`, `mrkdwn`, and `image`. A `section` accessory must be an `image`.
  - `validateLayoutBlocks` then checks the shape of each block.
  - Any other type at any depth fails. A new block type is refused until someone adds it to the list.
- A failure throws `error-agent-invalid-blocks` (400). `details.rejected` lists each rejected block with `index`, `type`, `reason` (`interactive`, `type-not-allowed`, or `invalid`), and the `path` and `expected` values from the validator.
- The rest-typings schema types `blocks` as an array of objects with a string `type`, and no more. A stricter schema would fail in ajv with no `details`, and the MCP flattening would drop its union branches.
- **RQ-5 answer**: the agent learns through what MCP already carries.
  - The tool description of `post_agents_reply` and `post_agents_post` lists the allowed types and gives one example of a `section` and a `context` block.
  - The `blocks` property description repeats the allowed types.
  - `error-agent-invalid-blocks` names each rejected block and the expected shape, so the agent can fix the call.
- The endpoints refuse a message with blocks and no text, so a client that does not render blocks still shows the text. V-10 checks that the web client shows the text and the blocks together.

### Rationale

- An allow list denies by default, so a block type added to UiKit later cannot add an interactive element to an agent message.
- The validator already exists. Only the type list is new.

### Alternatives

- An MCP resource or prompt with the UiKit reference. Rejected for this iteration: the MCP server supports neither, and the description and the errors reach every harness. Revisit with SH-010.
- A published skill for agent frameworks. Rejected: it lives outside the platform, and it would drift from the allow list.
- A deny list of interactive elements. Rejected: a new interactive element would pass.
- The full UiKit JSON schema in the tool input. Rejected: the MCP flattening keeps one union branch, so the schema would be wrong.

## D-21: Agents page and admin-only controls (FR-009, FR-030, FR-044 to FR-046, FR-058)

*Added 2026-12-04, for the spec session of that date.*

### Findings

- The admin menu is a static list in `apps/meteor/client/views/admin/sidebarItems.ts`. Each item holds a `permissionGranted` callback. Each page registers a route in `apps/meteor/client/views/admin/routes.tsx` with `registerAdminRoute`.
- The Users page reads `users.listByStatus` through `useFilteredUsers` and `usePendingUsersCount`. No other client calls that route. The server filter lives in `findPaginatedUsersByStatus` (`apps/meteor/server/api/lib/users.ts`), outside a model. It matches `type` by equality only.
- `users.autocomplete` lists any user. No route lists the users who hold a permission.
- REST auth reads `X-User-Id` and `X-Auth-Token` only. Only the MCP route reads an OAuth Bearer token (`apps/meteor/ee/server/api/mcp/index.ts:70-82`).

### Decision

- **Agents page**: a new route `/admin/agents/:context?/:id?` and a menu item "Agents" behind `manage-agents`. The page reuses the user administration components: the page layout, the table, the contextual bar, and the user info panel. Its contexts:
  - `new`: the registration form (F-12).
  - `info`: the agent info with the lifetime actions (F-8).
  - `edit`: the description, the owner, the reply mode, and the rooms (F-4).
- **List**: `agents.list?searchTerm=&offset=&count=` reads `Agents.findPaginatedAgents(searchTerm, options)`. It matches `type: 'agent'` and the name or username. Permission: `manage-agents`.
- **Users list**: R-5 moves the filter of `findPaginatedUsersByStatus` into the named model method `Users.findPaginatedUsersByStatus(filters, options)`, with no change in results. F-4 adds an `excludeTypes` parameter to it, and `users.listByStatus` passes `['agent']` when the request names no `type`. The model holds no agent rule. The Users page is the only caller, so no other list changes. Member lists, mentions, and the directory still show agents.
- **Owner picker**: `agents.owners.autocomplete?term=` reads the roles that hold `register-agents` with the existing `Permissions.findOneById`, then `Users.findActiveHumansInRolesByTerm(roles, term, options)`. That method matches active users whose type is not `agent`, `bot`, or `app`. Permission: `register-agents`. `agents.register` and `agents.update` check the owner again on the server and refuse with `error-agent-owner-not-allowed` naming `register-agents` (FR-009, FR-045).
- **Admin-only controls**: `agents.suspend`, `agents.reactivate`, `agents.credential.rotate`, and `agents.credential.revoke` require `manage-agents`. The owner branch and the owner tools in the catalog go away (SH-011). The owner still holds `register-agents`, so owner controls can arrive with no data change.
- **Approval card with no approvers**: `agents.approvals.create` with no `approverIds` reads the owner subscription with `Subscriptions.findOneByRoomIdAndUserId`. With no owner or no joined subscription, it refuses with `error-agent-approvers-required` (400), and the message tells the agent to name approvers who are room members (FR-030).

### Rationale

- One page behind one permission matches US3 scenario 4 and FR-044. The user administration components keep DC-1.
- The picker lists only valid owners, so FR-009 ships in full (DC-2). The server check stays the source of truth.
- Constitution II forbids a filter outside a model, so the agent exclusion waits for R-5 to move the existing filter into the Users model (decided 2026-12-04).

### Alternatives

- Keep agents in the Users list with an agent section. Rejected by FR-044.
- A client-side filter of the Users list. Rejected: the counts and the pagination would be wrong.
- `users.autocomplete` for the owner picker with a server refusal only. Rejected: FR-009 asks the admin to pick from the permitted humans, and DC-2 lists FR-009.
- A `type` exclusion parameter on `users.listByStatus`. Rejected: a new public parameter for one caller.
- One condition added to the existing filter outside a model. Rejected: it breaks constitution II (decided 2026-12-04).

## D-22: Own credential and profile controls (FR-066, FR-067)

*Added 2026-12-07.*

- **Decision**: Two new permissions gate the own-account controls that need no permission today.
  - `manage-own-credentials`: the personal access token endpoints and methods, the password change, the email change, the two-factor endpoints, and `users.deleteOwnAccount`.
  - `manage-own-profile`: `users.updateOwnBasicInfo` for the name, the username, and the bio, `users.setAvatar` and `users.resetAvatar` on the own account, the `setUsername` method, `saveUserProfile`, and the status text of `users.setStatus`. The presence status stays open, because a DDP login sets it.
  - A migration adds both permissions to every built-in role, except `agent`. Custom roles do not get them (decided 2026-12-07): an admin grants them by hand. Users whose only roles are custom are not a known use case, so DC-2 does not apply. The existing settings, such as `Accounts_AllowUserProfileChange` and `Accounts_AllowPasswordChange`, still apply on top.
  - Each endpoint adds the permission to its `permissionsRequired`, so the D-17 audit and the D-4 tool filter read it with no extra code.
- **Rationale**: The checks run through `hasPermission`, so they hold on REST, DDP, and MCP, and the owner cap applies too. Two permissions let a later policy grant profile edits without credential control.
- **Alternatives**: A check on the user type in each endpoint. Rejected: the 2026-12-07 clarification wants access from roles, not from type checks.
- **Verify**: V-16.

## D-14: Role assignment guard (FR-004)

- **Decision**: The role assignment path rejects the `agent` role for a user whose type is not `agent`. It also rejects the removal of the `agent` role from an agent.
- **Rationale**: `users.create` and `users.update` accept a `roles` array, so the role is the only way a human account could look like an agent.

## Amendments

An amendment adds a decision after the plan. It does not change the entries above unless it says so.

### A-1 (2026-11-19): Long-poll delivery over MCP

**Status**: Proposed. It revisits RQ-1 and sizes the upgrade path of SH-006. F-5 still ships the poll. The revision of 2026-11-19 replaces the doorbell over `subscriptions/listen` with a long poll on `agents.messages`.

#### Findings

- Every saved or updated message reaches `Message.afterSave`. That method broadcasts `watch.messages` (`apps/meteor/server/services/messages/service.ts:286-292`, `apps/meteor/server/lib/notifyListener.ts:496-502`). An edit of the approval card takes the same path, and so does a reaction.
- The broadcast reaches every instance in a multi-instance monolith with the `scalability` module, and every node in microservices mode ([docs/service-brokers.md](../../docs/service-brokers.md#events-across-instances)). A wait on any instance hears every message, so the load balancer needs no sticky routing. Without the module, the instances of a multi-instance monolith do not see each other's events.
- The broadcast is at most once, with no replay.
- The broadcast runs after the URL preview parse. A message with a link reaches a listener later, the same as it reaches a web client.
- The MCP endpoint answers every request with `application/json` (`apps/meteor/ee/server/api/mcp/index.ts:219`). It sends no SSE response, so no byte flows while a call waits.
- The MCP dispatch aborts a loopback REST call after 20 s (`apps/meteor/ee/server/api/mcp/dispatch.ts:14`). A wait must end before that limit.
- The HTTP server closes a socket after 5 s idle. During a request, Meteor's request callback raises the socket timeout to 120 s and restores 5 s on finish (`apps/meteor/server/lib/http/httpServer.ts:36-41`). With `HTTP_SOCKET_TIMEOUT_MS` set, the timeout is that value for the whole socket.
- MCP revision 2026-07-28 removes sessions, the GET stream, `resources/subscribe`, and `Last-Event-ID`. It adds `subscriptions/listen`, whose notifications carry only a resource URI ([changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog), [subscriptions](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/subscriptions)). A harness that hears that doorbell must still call a read.
- The Events extension (SEP-3415) carries content with cursors and replay. Client support is new, and the team judges it not stable enough to build on.
- A chat host does not start a model turn on its own. A low-latency path helps a harness that drives its MCP client in code.

#### Decision (proposed)

- **Long poll**: `agents.messages` gains a `wait` parameter, from 0 to 15 s. With `wait` above 0 and nothing to return, the route holds the request until a matching event arrives or the wait ends. It then returns the same body as a plain poll. `get_agents_messages` passes `wait` through, so the tool needs no custom handler.
- **Order**: The route registers with the hub first, then reads from the cursor. A non-empty read returns at once. Otherwise the route waits for a ring and reads again. An event between two calls therefore is never lost.
- **Hub**: A local service `AgentEvents` runs on each instance. It listens to `watch.messages` and to the F-7 `agent.approval.decided` event. It indexes room id to the waiting calls, for agents with a waiting call only. Several events in 250 ms merge into one ring.
- **Room set**: The route passes the allowed rooms that `agents.messages` already reads. A room added during a wait counts from the next call.
- **Match**: The hub uses the D-10 reply-mode filter. A refactor moves that filter into a pure predicate that `agents.messages` and the hub share. The predicate drops a message the cursor already passed, so an edit or a reaction on an old message does not end a wait.
- **Transport**: Every MCP revision the server supports, with no change to the transport. Revision 2026-07-28 is not needed.
- **Poll stays**: `wait=0`, the default, keeps the F-5 behavior. The RQ-1 cursor does not change.

#### Rationale

- The response carries the content. A doorbell would cost the harness the same read call, plus a stream to keep open.
- The hub carries no message content. The route reloads the agent and its allowed rooms before the final read, so a scope change or a revocation during the wait leaks nothing (FR-016).
- The read runs from the cursor. At-most-once broadcast therefore loses no message, and the hub needs no replay.
- The route holds a plain request. It needs no SSE, no stream lifecycle, and no MCP revision support.

#### Limits and safeguards

- An agent may hold one waiting call per instance. A second call ends the first with an empty result.
- The 15 s cap stays under the 20 s dispatch timeout and the 120 s request socket timeout. A deployment that sets `HTTP_SOCKET_TIMEOUT_MS` below 16 s must lower the cap to match.
- Each call counts against the MCP rate limiter and the guard's call cap. An idle agent makes 4 calls a minute, against 30 at a 2 s poll.
- Server shutdown ends every wait with an empty result.
- Cost per message: one map lookup per instance. Cost per waiting agent: one held request.
- A multi-instance monolith without the `scalability` module hears only local events. The wait then returns at its cap for messages saved on another instance. The latency floor becomes 15 s, and no message is lost.

#### Alternatives

- **A doorbell over `subscriptions/listen`** (the first A-1 proposal): Rejected. The harness still calls the read, so the doorbell saves no call. It needs revision 2026-07-28 support (R-2), harness SDKs on that revision, and an SSE stream with keep-alive and closure.
- **The Events extension (SEP-3415)**: Rejected for now. It carries content with replay, but client support is not stable. Revisit when the harness SDKs support it.
- **The older revisions, with sessions**: Rejected. They need a session store across instances, and revision 2026-07-28 removes them.
- **A REST SSE endpoint, `GET agents.events`**: Rejected. FR-053 refuses an agent credential on REST.
- **DDP subscriptions**: They ship in this iteration (D-16). A-1 serves a harness that speaks only MCP.
- **Webhooks**: Unchanged from RQ-1.

#### To verify before the build

- **V-1**: A request held 15 s survives the socket timeouts, with and without `HTTP_SOCKET_TIMEOUT_MS`, behind the CI proxy as well.
- **V-2**: The loopback dispatch passes a client abort to the REST route, so a closed MCP call releases its wait.
- **V-3**: The MCP SDKs that harnesses use (TypeScript, Python) allow a tool call of 15 s under their default request timeout.

### A-2 (2026-11-19): Prior art for the reply modes

**Status**: Findings only. It records how other chat platforms name and gate the FR-024 reply modes. It changes no decision. A web search on 2026-11-19 checked each claim against the platform docs.

#### Findings

- No platform's official docs use "mention mode", "ambient mode", or "autonomous mode". Each platform gates two things apart: the messages a bot reads, and whether it may post with no trigger.

| Platform | Mention only (default) | Every message | Post with no trigger |
|----------|------------------------|---------------|----------------------|
| Slack | `app_mention` event, scope `app_mentions.read` ([doc](https://docs.slack.dev/reference/events/app_mention)) | `message.channels` / `message.groups`, scopes `channels:history` / `groups:history` ([doc](https://docs.slack.dev/reference/events/message.channels)) | `chat.postMessage` needs `chat:write`, and membership or `chat:write.public` ([doc](https://docs.slack.dev/reference/methods/chat.postMessage)) |
| Discord | Without the Message Content intent, content fields are empty except in the app's own messages, DMs, messages that mention the app, and context-menu targets | The Message Content privileged intent. An app in 100+ guilds needs verification and approval ([doc](https://docs.discord.com/developers/events/gateway#message-content-intent)) | No gate beyond channel permissions |
| Telegram | Privacy mode, on by default: commands addressed to the bot, replies to its messages, inline messages via the bot. The docs do not list plain @mentions ([doc](https://core.telegram.org/bots/features#privacy-mode)) | Privacy mode off through BotFather, or the bot as group admin | No gate |
| Microsoft Teams | A bot in a channel or group chat receives only messages that @mention it | RSC permissions `ChannelMessage.Read.Group` and `ChatMessage.Read.Chat`. Messages from other bots never arrive ([doc](https://learn.microsoft.com/en-us/microsoftteams/platform/agents-in-teams/enable-receive-all-chat-messages)) | "Proactive message": any message not in response to a user ([doc](https://learn.microsoft.com/en-us/microsoftteams/platform/bots/how-to/conversations/send-proactive-messages)) |
| Google Chat | A `MESSAGE` event on @mention or slash command in a space, and on every DM ([doc](https://developers.google.com/workspace/chat/receive-respond-interactions)) | A Workspace Events API subscription to `google.workspace.chat.message.v1.created` ([doc](https://developers.google.com/workspace/events/guides/events-chat)) | "Proactive messages" ([doc](https://developers.google.com/workspace/chat/api/guides/message-formats)) |
| Mattermost | Outgoing webhooks on trigger words, public channels only ([doc](https://docs.mattermost.com/developers/integrate/webhooks/outgoing)) | An outgoing webhook with no trigger words | Not checked |
| Zulip | Interactive bots on DMs and @mentions ([doc](https://zulip.com/api/running-bots)) | The event queue with `event_types: ["message"]`, for subscribed channels or `all_public_streams` ([doc](https://zulip.com/api/real-time-events)) | Not checked |

- **"Ambient" has a different meaning in the field.** LangChain introduced "ambient agents" on 2025-01-14: agents that "listen to an event stream and act on it accordingly" ([post](https://www.langchain.com/blog/introducing-ambient-agents)). The term covers background, event-driven work, not "reads every message in a room". That sense sits closer to the FR-028 autonomous mode than to ambient mode.
- **"Proactive" is the platform term for FR-028.** Teams and Google Chat both use it for a message with no trigger.
- **Third-party agent tools use close names:**
  - herdctl gives each Slack channel a `mention` mode (the default) or an `auto` mode, which answers every message ([doc](https://herdctl.dev/integrations/slack/)).
  - dam has an "ambient mode" for Telegram, off by default and toggled by chat admins. Every group message reaches the agent as a "read-along" turn, and the agent speaks only when it helps ([PR #5484](https://github.com/dam-agents/dam/pull/5484), merged 2026-10-20).
  - A third-party blog describes an "ambient mode" in Claude Tag that lets Claude post without a tag ([blog](https://ofox.ai/blog/claude-tag-slack-setup-guide-2026/)). Anthropic's help article does not use the term ([doc](https://support.claude.com/en/articles/15594475-what-is-claude-tag)).
- **Not verified**: Telegram delivery of plain @mentions under privacy mode, Mattermost bot accounts on the WebSocket, and the Zulip difference between outgoing webhooks and generic bots.

#### Open question

- Do the FR-024 names stay? The data suggests "mention" is safe. "Ambient" clashes with the LangChain sense, but dam uses it in the FR-025 sense. "Proactive" is the platform term for what autonomous mode adds.

### A-3 (2026-11-19): Outgoing webhook delivery

**Status**: Proposed. It revisits the webhook alternative of RQ-1 as a second upgrade path for SH-006, next to A-1. F-5 still ships the poll.

#### Findings

- Outgoing integrations already post events to a URL (`apps/meteor/server/lib/integrations/lib/triggerHandler.ts`). They hook `afterSaveMessage` at low priority (`apps/meteor/server/lib/integrations/triggers.ts:11-16`), and they do not await the HTTP call.
- Outgoing integrations skip the SSRF check, because only admins configure them (`triggerHandler.ts:622`). An agent registrant needs only `register-agents`, so an agent webhook cannot take that exemption.
- Outgoing integrations post the response body back as a message, and they can run a script in `isolated-vm`. Either would let a webhook post past the agent guard (FR-050, FR-053).
- Outgoing integrations pick a trigger by room and trigger words, not by the D-10 reply mode.
- Outgoing integrations retry in memory with `setTimeout` (`triggerHandler.ts:722-757`). A restart loses a pending retry.
- `serverFetch` enforces the SSRF check with DNS pinning when `ignoreSsrfValidation` is `false`, and it takes the `SSRF_Allowlist` setting as the allow list (`packages/server-fetch/src/index.ts:53-88`, `apps/meteor/server/modules/apps/bridges/http.ts:86`).
- `afterSaveMessage` runs on the instance that saves the message, for a send and for an edit (`apps/meteor/server/lib/messages/sendMessage.ts`, `updateMessage.ts`). One instance sends each webhook, with or without the `scalability` module.
- A harness behind NAT, for example a desktop client, has no URL the server can reach. A hosted harness has one.

#### Decision (proposed)

- **Registration**: `agents.register` takes an optional `webhookUrl`. The response returns a webhook secret once, next to the credential. An admin sets, changes, or clears the URL with `agents.update`. A credential rotation also rotates the webhook secret.
- **URL rules**: `https` only, unless the host is on `SSRF_Allowlist`. The server runs the SSRF check at registration, at each update, and at each send. A refused URL gets `error-agent-webhook-url-refused`.
- **Trigger**: A new `afterSaveMessage` callback at low priority, the same hook the integrations use. It skips edits. The F-7 decision path sends each approval decision.
- **Selection**: Each instance caches the ids of the active agents with a webhook, and refreshes the cache on each agent change. Per saved message, one indexed subscription read keeps the cached agents that are members of the room (FR-061, revised 2026-11-24). With no agent in the cache, the sender reads nothing.
- **Checks per send**: `canAccessRoom` with the D-3 pre-check, the suspension, the AI license module (D-18), and the D-10 reply-mode predicate (R-3 from A-1). A webhook follows the reply mode, the same as `get_agents_messages`.
- **Body**: The `agents.messages` body with one item and a `cursor`. A harness parses both paths with one parser.
- **Signature**: `X-RC-Agent-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "t.body">`. The harness refuses a timestamp older than 5 minutes. The request carries no agent credential.
- **Send**: `serverFetch` with the SSRF check, a 5 s timeout, and no redirect. A `2xx` counts as delivered. The server ignores the response body. The agent replies over MCP only (FR-053).
- **Retry**: 2 more tries, after 2 s and 4 s, in memory. After the last failure, the server logs the failure and drops the item.
- **Poll stays**: The harness polls `get_agents_messages` from the last webhook cursor at start-up and every 60 s, to recover a dropped item.

#### Rationale

- A webhook delivers content at the speed of a save, with no held request and no open socket on the harness side.
- A new sender keeps the SSRF check, the reply-mode filter, and the guard. A reuse of outgoing integrations would remove all three.
- The send runs off the save path, so a slow webhook does not slow the post (FR-051).
- The signature proves the origin without a credential on the wire, so a leaked webhook log does not leak agent access.

#### Limits and safeguards

- Delivery is best effort. A restart, a long outage, or 3 failed tries drop the item. The 60 s poll recovers it, so the latency floor for a dropped item is 60 s.
- At most 10 sends per agent run at once on an instance. An item over the cap is dropped, and the poll recovers it.
- The server does not disable a failing webhook. An admin clears the URL.
- An edit and a reaction send nothing. A harness that needs edits subscribes over DDP (D-16).

#### Alternatives

- **Reuse outgoing integrations**, with one integration per agent: Rejected. It skips the SSRF check, posts the response body as a message, runs scripts, and ignores the reply mode. Each fix would change behavior for existing integrations (DC-2).
- **A durable queue with retries across restarts**: Rejected for now. It needs a new collection and a worker. The poll gives the same recovery.
- **A long poll (A-1)**: Not exclusive. A-1 serves a harness with no public URL. A-3 serves a hosted harness. Both share R-3.

#### To verify before the build

- **V-8**: `serverFetch` can turn off redirects while it keeps the SSRF check.
- **V-9**: The CI API tests can reach a local receiver through `SSRF_Allowlist`.
