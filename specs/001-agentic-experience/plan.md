# Implementation Plan: Agent Identity and Access

**Branch**: `001-agentic-experience` | **Date**: 2026-11-18, revised 2026-11-19 for FR-053 to FR-055, 2026-11-24 for FR-057 and FR-061 to FR-064, 2026-12-04 for the admin form as the only registration path, the Agents page, and the P1 approval card and lifetime stories, and 2026-12-07 for open entry points and the owner cap | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/001-agentic-experience/spec.md`

## Summary

An agent is a user with `type: 'agent'`, the protected role `agent`, and an `agent` subdocument for the owner, reply mode, and status. The room allow list is the agent room membership, with no separate list (FR-061).

- **Registration**: an admin with `register-agents` fills the registration form on the Agents page (RP-5). The form calls `agents.register` with the picked owner. Every agent gets the `agent` role (SH-009). `agents.register` needs `register-agents` and `manage-agents`, the permissions of the form, so a PAT call follows the form rules (FR-058). The server returns a PAT on the agent user once. The MCP catalog holds no registration tool, so RP-1, RP-2, and FR-056 wait (SH-005).
- **Agents page**: a new admin page, behind `manage-agents`, lists the agents and holds every agent control: registration, edits, the room allow list, credential revoke and rotation, suspension, and deletion. The Users list hides agents (FR-044). Only admins use the lifetime controls; owner controls wait (SH-011).
- **Entry points**: an agent calls any REST endpoint, DDP method, DDP subscription, or MCP tool with its PAT (FR-053, FR-054). The MCP server adds the agent-specific tools. Without the AI license module, every agent call fails (D-18).
- **Scope**: each rule sits where every entry point already passes (D-3). The `Authorization` service caps each agent permission at the owner's permission in the same scope. A `canAccessRoom` pre-check keeps private rooms and direct messages inside the allow list. The shared send path applies the allow list, the post limit, and the badge flag to every agent post. The block check waits (SH-016). `agentGuard` in the REST auth middleware refuses a suspended agent and an unlicensed workspace. The MCP tool list shows the tools whose route permissions the agent passes (D-4). A response middleware audits the agent-specific denials, at most once per agent per rule per minute (FR-017, D-17).
- **Room membership**: only an actor with `manage-agents` adds an agent to a room, on every path. A check in the shared add path, a backstop in `Room.createUserSubscription`, and an explicit check on each path that bypasses both enforce it (FR-062, D-19). Any member remover may remove an agent (FR-063). Each add, removal, and refused add is audited (FR-064).
- **Delivery**: the agent polls `get_agents_messages` every 2 s, or subscribes to its room streams over DDP. It posts through `agents.reply`, which picks the thread or the conversation, through `agents.post` in autonomous mode, or through any generic send endpoint. Every send path takes the blocks that the platform accepts for any user. The block allow list waits (FR-057, SH-016).
- **Badge**: a message field `agent: true`, which the shared send path sets for every agent post, and the user type drive the badge in the web client.
- **Approval card**: a core UiKit app runs the approval card with an atomic first-decision lock. The agent posts a card and reads its decision through two MCP tools. A card with no approvers is refused when the owner is not a room member (FR-030).

Decisions and alternatives: [research.md](research.md). Shortcuts: [shortcuts.md](shortcuts.md).

## Technical Context

**Language/Version**: TypeScript on Node 22. Meteor server in `apps/meteor`.

**Primary Dependencies**: Hono API router (`API.v1`), the workspace MCP server (`apps/meteor/ee/server/api/mcp/`), `@rocket.chat/ddp-server`, `@rocket.chat/streamer`, the account service (`ee/apps/account-service`), `@rocket.chat/models`, `@rocket.chat/authorization`, UiKit core apps, React and Fuselage, `@rocket.chat/ui-contexts`, `@rocket.chat/cron`. No new runtime dependency.

**Storage**: MongoDB. The `users` collection gains the `agent` subdocument. The `rocketchat_subscription` collection holds the room allow list, as it holds every membership. A new collection `rocketchat_agent_approvals` holds approval cards. Messages gain the `agent` field.

**Testing**: Jest and Mocha unit tests next to the files they test, with `mockModel`. API tests in `apps/meteor/tests/end-to-end/api/`. Playwright E2E tests in `apps/meteor/tests/e2e/`.

**Target Platform**: Rocket.Chat server, single instance and multi-instance. Web client. Mobile and desktop clients wait (SH-001).

**Project Type**: Web service and web client in a monorepo.

**Performance Goals**:
- An agent learns of a message within 5 s (FR-049, SC-009). The DDP path delivers at the speed of a web client.
- An agent posts 60 messages per minute at most (FR-050).
- With 10 agents at the limit, human message delivery slows by 10% at most (SC-010).

**Constraints**:
- DC-1: take the fastest path, and reuse the user model, the roles, the PATs, the user administration components, the UiKit surface, and the MCP catalog.
- DC-2: ship the scope requirements in full, and break no bot, PAT, integration, or human MCP use. FR-056 leaves the DC-2 list until RP-2 ships.
- The MCP server stays EE and license-gated. Agents depend on the AI license module, not on `MCP_Enabled`: without the module, agents cannot register, call, or log in over DDP, and their data stays (D-18). With `MCP_Enabled` off, agents lose only the MCP tools. The guard, the role, and the `agents.*` endpoints are core code.
- DDP rules hold in both deployments: the monolith's DDP server and ddp-streamer with the account service.

**Scale/Scope**: 10 concurrent agents per workspace for the SC-010 test. One credential per agent.

All research questions are resolved in [research.md](research.md), RQ-5 included. No NEEDS CLARIFICATION remains. Ten assumptions get a check in the first tasks (V-6, V-7, V-10 to V-17). V-5 retired with the dispatch secret.

PQ-1 is decided (2026-12-04): a new agent joins no default channel (FR-010). `AgentService.register` inserts the agent through `Agents.insertAgent`, which never runs `addUserToDefaultChannels`, so the allow list starts empty. The FR-062 check on `addUserToDefaultChannels` (F-13) backs this up.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Pre-research | Post-design | Evidence |
|-----------|--------------|-------------|----------|
| I. One concern per change | Pass | Pass | The delivery order below gives one pull request per concern. The enabling refactors R-1 and R-5 sit below the features. The room add guard (F-13) ships before any agent can exist. |
| II. Named model methods | Pass | Pass | Every new query is a named method on `Agents`, `Users`, `Messages`, or `AgentApprovals`, declared in `packages/model-typings` ([data-model.md](data-model.md)). The denial audit slot is `Agents.claimAgentDenialAuditSlot`. The owner cap reads `Agents.findOneAgentOwnerById`. The room check reuses `Subscriptions.findOneByRoomIdAndUserId` with a projection. The guard and the endpoints pass only `projection`, `sort`, and `limit`. R-5 moves the Users list query into `Users.findPaginatedUsersByStatus` before F-4 adds the agent exclusion. |
| III. Tests prove the change | Pass | Pass | See [Testing](#testing). R-1 keeps the MCP tests green with no edits. |
| IV. Views isolated | Pass | Pass | The Agents page and the info panel reach the server through `useEndpoint` from `@rocket.chat/ui-contexts`. The page reuses the user administration components and layout containers. The badge is a presentational component with props only. The new screens compose layout containers. |
| V. Comments state intent | Pass with exception | Pass with exception | `shortcut:` comments state a limit (DC-3). See Complexity Tracking. The subsystem doc goes in `docs/features/agents.md`, and the identity decision goes in an ADR. The DDP rules for agents go in `docs/features/ddp-sessions.md`. |
| VI. Validated contracts | Pass | Pass | Every `agents.*` endpoint uses `API.v1.get()` or `.post()` with schemas in `packages/rest-typings` ([contracts/rest-agents.md](contracts/rest-agents.md)). New text uses keys in `en.i18n.json` only. |
| Workflow: changesets | Pass | Pass | Each feature pull request carries a changeset for `@rocket.chat/meteor` and for each published package it touches (`core-typings`, `model-typings`, `rest-typings`, `models`, `ui-client`, `authorization`). |
| Workflow: fixes and refactors listed | Pass | Pass | See [Delivery order](#delivery-order). This feature needs no fix. FR-051 ships reduced under SH-014: the `x-real-ip` trust fix is a separate platform pull request, outside this feature. |

## Project Structure

### Documentation (this feature)

```text
specs/001-agentic-experience/
├── spec.md
├── plan.md               # This file
├── research.md           # Phase 0
├── data-model.md         # Phase 1
├── quickstart.md         # Phase 1
├── shortcuts.md          # Shortcut ledger (DC-3)
├── contracts/
│   ├── rest-agents.md    # agents.* REST endpoints
│   ├── mcp-tools.md      # MCP catalog evaluation, agent tools, per-caller filter
│   ├── ddp-agents.md     # agent DDP login, methods, subscriptions
│   └── agent-webhook.md  # A-3: outgoing webhook request (proposed)
├── checklists/
└── tasks.md              # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
packages/core-typings/src/
├── IAgent.ts                             # new; IAgent extends IUser
├── IMessage/IMessage.ts                  # IMessage.agent
├── IAgentApproval.ts                     # new
└── ServerAudit/IAuditAgentEvent.ts       # new; keys added to IServerEvents

packages/model-typings/src/models/
├── IAgentsModel.ts                       # new; extends IUsersModel
├── IUsersModel.ts                        # findPaginatedUsersByStatus (R-5), findActiveHumansInRolesByTerm (owner picker)
├── IMessagesModel.ts                     # findVisibleByRoomIdsAfterTimestamp
└── IAgentApprovalsModel.ts               # new

packages/models/src/models/
├── Agents.ts                             # new; AgentsRaw extends UsersRaw
├── Messages.ts                           # new method
└── AgentApprovals.ts                     # new

packages/rest-typings/src/v1/agents.ts    # new: request and response schemas
packages/authorization/src/
├── Authorization.ts                      # owner cap in all() and atLeastOne() for agent subjects
└── canAccessRoom.ts                      # agent pre-check before the validator chain: private rooms need membership

ee/apps/account-service/src/lib/loginViaResume.ts   # canAgentLogIn

apps/meteor/server/
├── lib/agents/                           # new
│   ├── agentGuard.ts                     # license, suspension, call cap
│   ├── agentSendCheck.ts                 # allow list, post limit, blocks, agent flag in the shared send path
│   ├── canAgentLogIn.ts                  # login rule (D-13)
│   ├── auditAgentDenial.ts               # error → rule map, uncapped re-check, slot claim, agent.call.denied
│   ├── endAgentSessions.ts               # user.forceLogout on scope changes and license loss
│   ├── registerAgent.ts, updateAgent.ts, agentCredential.ts, agentLifetime.ts
│   ├── listAgentMessages.ts              # reply-mode filter
│   ├── agentRoomMembership.ts            # FR-062 check, membership audit, forced logout on removal
│   ├── postAgentReply.ts                 # thread or conversation placement
│   └── approvals/                        # create, decide, expire
├── api/v1/agents.ts                      # new: agents.* endpoints
├── api/lib/users.ts                      # findPaginatedUsersByStatus calls the Users model method (R-5)
├── api/v1/middlewares/authentication.ts  # calls agentGuard for agent users
├── api/v1/middlewares/auditAgentDenials.ts  # response middleware for agent denials (D-17)
├── lib/messages/                         # shared send path calls agentSendCheck (V-14)
├── lib/authorization/constant/permissions.ts, upsertPermissions.ts   # role and permissions
├── lib/auth/startup.js                   # canAgentLogIn in validateLoginAttempt
├── lib/rooms/                            # FR-062 on createRoom, createDirectRoom, addUserToDefaultChannels; audit in deleteRoom
├── meteor-methods/rooms/addAllUserToRoom.ts   # skips agents
├── services/room/service.ts              # createUserSubscription backstop for agents
├── lib/realtime/ddpServer.ts             # method wrapper audits agent denials (D-17)
├── lib/roles/                            # agent role guard
├── modules/core-apps/agentApproval.module.ts   # new UiKit core app
└── startup/cron.ts                        # registers the approval expiry sweep

apps/meteor/ee/server/api/mcp/
├── index.ts                              # pass the user type into McpAuth
├── server.ts                             # listTools(auth) for tools/list and tools/call
└── catalog.ts                            # agent tools; permission filter for agents; no registration or owner tool

apps/meteor/lib/roles/getMostImportantRole.ts   # agent role order

apps/meteor/client/
├── components/message/header/            # AgentBadge next to MessageRoles
├── views/room/contextualBar/UserInfo/    # agent info section
├── views/room/UserCard/                  # badge on the user card
├── views/admin/agents/                   # new: Agents page, registration form, edit, info and lifetime actions
├── views/admin/routes.tsx, sidebarItems.ts   # admin-agents route and menu item
└── views/admin/users/                    # badge only; the Users list hides agents

packages/ui-client/src/components/UserInfo/   # agent fields in UserInfo
packages/i18n/src/locales/en.i18n.json        # Agent_* keys

apps/meteor/tests/end-to-end/api/agents.ts       # scope suite over MCP and REST
apps/meteor/tests/end-to-end/api/agents-ddp.ts   # DDP login, methods, subscriptions
apps/meteor/tests/e2e/agents.spec.ts             # Agents page, registration form, badge, allow list, approval card

docs/features/agents.md                   # new subsystem doc
docs/features/mcp-server.md               # agent callers, new tools, permission filter
docs/features/ddp-sessions.md             # agent sessions
docs/adr/NNNN-agent-user-type.md          # identity decision
```

**Structure Decision**: The feature extends the existing Meteor app and its shared packages. Server logic goes in `apps/meteor/server/lib/agents/` under [docs/backend-folder-structure.md](../../docs/backend-folder-structure.md). The owner cap and the room pre-check go in `packages/authorization`, because every entry point and ddp-streamer reach them there. The MCP changes stay in the EE MCP folder. No new app or package is created.

## Delivery order

Each step is one pull request with one concern (constitution I). The order puts the refactors first and keeps every scope check in place before any agent can exist (DC-2). The rows are in delivery order. R-4 and F-10 keep their ids from the 2026-11-19 revision, so A-1 keeps R-3 and F-9. The 2026-11-19 revision of A-1 retires R-2. The 2026-12-04 revision keeps every id: F-3 loses the MCP and OAuth paths, F-4 gains the Agents page, and F-8 loses the owner controls. It adds R-5. The 2026-12-07 revision retires R-4, renames F-2 and splits it into F-2a, F-2b, and F-2c, drops the DDP call check from F-10, and adds the prerequisite P-1.

| Step | Kind | Title | Stories | Content |
|------|------|-------|---------|---------|
| P-1 | chore | Dispatch MCP tool calls in-process through the REST router | none | Prerequisite pull request [#42349](https://github.com/RocketChat/Rocket.Chat/pull/42349), merged before F-2b. A tool call carries the caller's IP, so route IP limits count the real client (V-17). |
| R-1 | refactor | Pass the MCP caller to the tool listing | none | `McpAuth` carries the user type. `listTools(auth)` serves both `tools/list` and `tools/call`. Behavior for humans stays the same. The existing MCP tests stay green with no edits. |
| R-5 | refactor | Move the admin user list query into the Users model | none | `Users.findPaginatedUsersByStatus(filters, options)` in `packages/models`, declared in `IUsersModel`, builds the filter that `findPaginatedUsersByStatus` in `apps/meteor/server/api/lib/users.ts` builds today. The caller keeps the permission check and passes `searchEmails`. `users.listByStatus` returns the same results. The existing tests stay green with no edits. |
| F-1 | feat | Add the agent user type | US1, US2 | The `IUser.agent` type, the `agent` role, the `register-agents` and `manage-agents` permissions, the `manage-own-credentials` and `manage-own-profile` permissions on the own-account controls with their migration to the built-in roles (FR-066, FR-067, D-22), the role order, the role guard (FR-004), the audit keys, and the ADR. `canAgentLogIn` refuses every agent login in this step, in the monolith and in the account service (FR-019). |
| F-2a | feat | Bound agents by their roles, rooms, and owner | US2, US3 | The owner cap in the `Authorization` service, the `canAccessRoom` pre-check, and the permission filter in the MCP tool list (D-3, D-4). Each rule has no effect until an agent exists. |
| F-2b | feat | Check agent posts and calls | US2, US3 | `agentSendCheck` in the shared send path (allow list, post counter, `agent: true`; no block check, SH-016), `agentGuard` in the auth middleware (license, suspension, call cap), and the per-agent rate limits on the `agents.*` routes and the MCP route (RQ-3, FR-051). Each rule has no effect until an agent exists. |
| F-2c | feat | Audit agent denials | US2, US3 | The denial audit middleware for REST and DDP methods (FR-017, D-17). It needs F-2a for the uncapped re-check. |
| F-13 | feat | Restrict who adds agents to rooms | US3 | The `beforeAddUserToRoom` check, the `Room.createUserSubscription` backstop, the checks on `createRoom`, `createDirectRoom`, `addAllUserToRoom`, and `addUserToDefaultChannels`, the error `error-agent-add-not-allowed`, the membership audit keys, and the forced logout on removal (FR-062 to FR-064, D-19). It has no effect until an agent exists. |
| F-3 | feat | Add the agent registration endpoint | US2 | `agents.register` with the `ownerId` field, `agents.info`, `agents.me`, and the `get_agents_me` catalog tool. The endpoint refuses an owner without `register-agents` and names the permission (FR-009). It refuses a caller without `manage-agents`. The catalog gets no registration tool (D-21). `agents.register` refuses without the AI license module (D-18). `AgentService.register` calls `License.shouldPreventAction('activeUsers')` and refuses with `error-license-user-limit-reached` (FR-059). |
| F-4 | feat | Add the Agents page and authorize agents in rooms | US3, US6 | The "Agents" admin menu item and route behind `manage-agents`, `agents.list`, the agent table with the badge, the status, and the owner, the edit view for the description, the owner, the reply mode, and the rooms, and `agents.update`, which adds and removes memberships with the admin as the actor. `users.listByStatus` passes `excludeTypes: ['agent']` to the R-5 model method when the request names no type, so the Users list leaves agents out (FR-044). The agent UI gate hook (AI license module) hides the edit view, and `agents.update` refuses without the module (FR-060, D-18). The list stays. |
| F-12 | feat | Register agents on the Agents page | US2 | The "Register agent" header button behind `register-agents`, the seat gate, and the agent UI gate, the `new` contextual bar, the form with the owner picker, and the credential view shown once (FR-009, FR-012, FR-058, RP-5). The owner picker reads `agents.owners.autocomplete`, which lists only humans whose roles hold `register-agents`. |
| F-5 | feat | Deliver messages to agents and place their replies | US4 | `agents.messages`, `agents.reply`, `agents.post`, the Messages model method, and the catalog tools. |
| F-14 | feat | Let agents add UiKit blocks to messages | US4 | The `blocks` field on `agents.reply` and `agents.post`, and the tool descriptions and the developer docs that warn an interactive element never reaches the agent. The block check (`validateAgentBlocks`, `error-agent-invalid-blocks`) moves to the next iteration (FR-057, D-20, RQ-5, SH-016). |
| F-10 | feat | Let agents use DDP | US2, US4 | `canAgentLogIn` accepts a DDP `resume` login in the monolith and the account service. The forced logouts on scope changes and on license loss, and the DDP doc (FR-054, D-16, D-18). |
| DOC-1 | docs | Publish the agent developer guide | US2, US4 | A guide on the developer docs site, outside this repository: connect a harness over MCP with the agent PAT, poll `get_agents_messages`, reply, the reply modes, the block warning (SH-016), and the DDP option. It follows F-5, F-14, and F-10, and SC-002 is measured against it. |
| F-6 | feat | Show the agent badge | US1 | The badge on messages, the user card, and the info panel (FR-002). The info panel shows the agent type, the description, the owner, the roles, and the status from `agents.info`, and no owner when the owner is gone (FR-005, D-11). |
| F-7 | feat | Add approval cards | US5 | The `AgentApprovals` model, `agents.approvals.*` and their two MCP tools, the core UiKit app, the expiry cron, and the decision events in `agents.messages`. A card with no approvers gets `error-agent-approvers-required` when the owner is not a room member (FR-030). |
| F-8 | feat | Manage the agent lifetime | US6 | Suspend, reactivate, rotate, revoke, and delete, as `manage-agents` endpoints and as actions on the Agents page. The owner gets no control and the catalog gets no tool (SH-011). Each action that ends access also ends the agent DDP sessions through `endAgentSessions`. Suspend, reactivate, and rotate refuse without the AI license module, and the agent UI gate hides them. Revoke and delete stay open (FR-060). |

Every step delivers a P1 story: the 2026-12-04 revision moves US5 and US6 to P1. If time runs short, only F-14 moves to the next iteration with a ledger entry. F-7 and F-8 cannot move, because the approval card is the only approval step and revoke and suspend are the only answer to a leaked credential. F-10 and F-13 cannot move: DC-2 lists FR-054, FR-061, and FR-062.

F-13 ships before F-3. Membership is the allow list, so an agent added by a user without `manage-agents` would widen its scope at once.

F-1 refuses every agent login, and only F-10 opens the DDP login. Between the two, an agent has no DDP session, so no DDP call can skip the checks.

## Testing

| Area | Test | Proves |
|------|------|--------|
| Owner cap | Unit tests for the `Authorization` service with `mockModel`: an agent whose role and owner hold a permission, whose owner lacks it, whose owner holds it only in another room, and whose owner is gone. A human subject keeps the current result. | FR-015, FR-016, D-3, D-11 |
| Room pre-check | Unit tests for `canAccessRoom`: an agent in a public channel it did not join (allowed), a private group and a direct message it did not join (refused), and the same rooms as a member. | FR-022, FR-061 |
| Send check | Unit tests for `agentSendCheck`: a room off the list, post 61, a human sender (no effect), and the `agent: true` flag after a post and after an edit. An API test posts through `chat.postMessage`, `chat.sendMessage`, the `sendMessage` method, and `agents.reply`, and checks the flag, the allow list, and the limit on each. | FR-002, FR-050, V-14 |
| Scope over every entry point | An API test that calls one route per permission of the default agent role (`access-mcp`, `view-joined-room`, `view-d-room`), and one route whose permission the role lacks, over MCP, over REST, and over DDP methods, with the agent role holding and lacking the permission, and with the owner holding and lacking it. | SC-003, FR-039, FR-053 |
| Denial audit | Unit tests for the error map and the uncapped re-check, and for the slot claim with `mockModel`. An API test with five denials of one rule in one minute and one `agent.call.denied` entry. | FR-017, SC-005 |
| Agent login | Unit tests for `canAgentLogIn`: password, REST `login`, DDP `resume`, suspended agent, no AI license. The same cases for `loginViaResume` in the account service. | FR-019, FR-054, D-18 |
| DDP | An API test with a DDP client: login, a method call in and out of scope, a subscription to a member room, to a public channel, and to a private room off the list, `__my_messages__`, and the socket close after an allow list change. | FR-054, US2 scenario 9 |
| License and MCP off | An API test that turns off `MCP_Enabled` and checks that REST, DDP, and the registration keep working while the MCP call fails. A unit test with the AI license module missing checks the REST refusal, the DDP login refusal, the registration refusal, and the forced logout. | D-18, spec edge cases |
| Search and directory | An API test: the agent's owner joins a private group, and the agent does not. Over REST, MCP, and DDP, spotlight, `directory`, and the user autocomplete exclude that group, and its messages do not appear in `chat.search`. A public channel the agent did not join appears. | FR-040, SH-003, DC-2 |
| Tool list | An API test that compares `tools/list` for an agent with the tools whose route permissions it passes under the owner cap, and for a human with the catalog before the change. | FR-038, DC-2 |
| Registration | API tests over REST with a PAT for a picked owner, an owner without `register-agents`, a caller without `register-agents`, a caller with `register-agents` and without `manage-agents`, the credential shown once, an agent caller, and an empty allow list with no default channel. An API test that `tools/list` for a human holds no registration tool. An E2E test for the form, the owner picker, and the credential view. | FR-007 to FR-013, FR-058, US2 |
| Room allow list | An API test that adds and removes a room through `agents.update` and checks the membership and the history access. | FR-020 to FR-022, FR-061 |
| Users list query | R-5 keeps the existing `users.listByStatus` tests green with no edits. A unit test for the model method's filter, with each parameter. | R-5, constitution III |
| Agents page | An API test for `agents.list` with and without `manage-agents`, and for `users.listByStatus`, which returns no agent. An E2E test that the menu item shows only with `manage-agents`, the table shows the badge and the status, and the Users list shows no agent. | FR-044, US3 scenario 4, US6 scenarios 1 and 2 |
| Agent room adds | Unit tests for the FR-062 check and the backstop. An API test per add path with a user without `manage-agents`: `channels.invite`, `groups.invite`, `/invite`, `/invite-all-to`, `addUsersToRoom`, a team member add with autojoin rooms, `channels.create` and `groups.create` with members, a discussion with users, a group direct message, and `addAllUserToRoom`. Each expects `error-agent-add-not-allowed` naming `manage-agents`, no membership, and one `agent.room.add.refused` entry. The same paths succeed for an admin. A unit test per automated path (LDAP, SAML, and OAuth sync, Slack bridge, Apps Engine bridge, video conference) expects a refusal. | FR-062, FR-064, DC-2 |
| Agent room removals | An API test where a room owner without `manage-agents` kicks an agent. It expects the removal, the closed agent socket, the next post refused with `error-agent-room-not-allowed`, and one `agent.room.removed` entry. A room deletion writes one entry per agent. | FR-063, FR-064 |
| UiKit blocks | An API test over MCP and over `agents.reply` posts non-interactive blocks and reads them back. | FR-057 (reduced, SH-016) |
| Reply placement | Unit tests for `postAgentReply`: a room, a thread message, a direct message, threads disabled. An API test for each reply mode. | FR-025 to FR-028, SC-007 |
| Post limit | A unit test for the window counter, and an API test with 61 posts. | FR-050 |
| Rate limits | An API test that polls `agents.messages` every 2 s for 2 minutes with no error, and calls a generic route past its IP limit and expects the platform limit error. A test that a human MCP caller keeps the IP limit. P-1 carries the V-17 test with two MCP callers. | FR-051, RQ-3, V-17 |
| Role guard | Unit tests. | FR-004 |
| Own-account controls | An API test per endpoint in D-22 with the agent PAT, expecting a permission error, and with a human PAT, expecting today's result. A migration test checks both permissions on every built-in role except `agent`, and on no custom role. | FR-066, FR-067, DC-2 |
| Agent role defaults | A unit test checks that the `agent` role ships without the FR-043 permissions (user management, ban, mute, room settings, archive) and without `manage-own-credentials` or `manage-own-profile`. | FR-043, FR-066, FR-067 |
| Agent tools | An API test over MCP: `get_agents_me` returns the owner, the roles, the scope, the reply mode, and the rooms. `get_agents_messages` in mention and in ambient mode, across two rooms and a direct message, from a cursor, with a message from another agent with and without a mention. | FR-041, FR-042, FR-025 |
| Owner change | An API test: `agents.update` with a new owner who lacks `register-agents` gets `error-agent-owner-not-allowed`. A permitted owner succeeds. | FR-045 |
| Seats | A unit test for `AgentService.register` with a mocked license that has no free seat expects a refusal. | FR-059 |
| License UI gate | An E2E test without the AI license module: the Agents page hides the agent-specific controls, and list, revoke, and delete still work. An API test expects a refused edit of an agent-specific property. | FR-060 |
| Approval card | Unit tests for the decide and expire paths, and for a card with no approvers when the owner is and is not a room member. An E2E test for the card, a non-approver, the decision, and the expiry. | FR-029 to FR-035 |
| Lifetime | API tests that the owner without `manage-agents` gets `403` on suspend, rotate, and revoke, and that an admin succeeds. | FR-018, FR-046 |
| Badge | Component tests for the badge and its accessible label. An E2E test that compares an agent message, a bot message, and a human message. | FR-002, FR-003, FR-006 |
| Info panel | A component test for the agent section with an owner, with no owner, and with the suspended status. An E2E test opens the panel from an agent message. | FR-005, US1 scenario 3, edge case "owner leaves" |
| Audit | API tests that read the audit trail after each audited action. | FR-017, FR-035, FR-048, SC-005 |
| Load | A manual run of the SC-010 scenario with 10 agents at the limit, before release. | FR-051, SC-009, SC-010 |
| Regression | The existing bot, PAT, integration, MCP, DDP, and ddp-streamer test suites stay green. | DC-2 |
| Microservices | A manual run of the DDP scenario in the quickstart against ddp-streamer, before release. | FR-054 |

## Post-design Constitution Check

The design passes every gate. The only exception is the `shortcut:` comment, which DC-3 requires. Complexity Tracking justifies it.

The 2026-12-07 revision adds no exception. The owner cap reads a named `Agents` method, and the denial audit claims its slot through a named method. It removes the DDP session type and the dispatch header.

The 2026-12-04 revision adds no exception. R-5 moves the Users list query into a named `Users` method, and F-4 passes the agent exclusion as a parameter, so the model holds no rule about agents. The owner picker reads a new named `Users` method. `agents.list` reads a new named `Agents` method.

The 2026-11-24 revision adds no exception. The membership audit uses typed `ServerEvents` keys. The block allow list is a code constant next to its validator, and its rules go in `docs/features/agents.md`. The room check reads a named Subscriptions method. The 2026-12-07 revision defers the block check (SH-016).

The 2026-11-19 revision adds no exception. The refusal audit slot is a named model method. The DDP contract is not a REST endpoint, so principle VI does not apply to it. Its errors reuse the `ClientSafeError` codes, and its rules go in `docs/features/ddp-sessions.md`.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Principle V: `shortcut: <limit>, <when to upgrade> (SH-NNN)` comments state a limit, not an intent, and their ledger lives in `specs/`, not `docs/` | DC-3 requires a marker in code for each shortcut, so the next iteration finds and removes each one. | A ledger alone does not show the limit at the code that carries it. A doc in `docs/` would describe temporary state that the next iteration deletes. |

## Amendments

### A-1 (2026-11-19): Long-poll delivery over MCP

**Status**: Proposed, not scheduled. The steps above do not change, and F-5 still ships the poll. Research and decision: [research.md, A-1](research.md#a-1-2026-11-19-long-poll-delivery-over-mcp). Contract: [contracts/mcp-tools.md, A-1](contracts/mcp-tools.md#amendment-a-1-long-poll-on-get_agents_messages).

If the team schedules it, two pull requests follow F-8:

| Step | Kind | Title | Stories | Content |
|------|------|-------|---------|---------|
| R-3 | refactor | Share the agent reply-mode filter | none | Move the D-10 filter into a pure predicate. `agents.messages` returns the same results. |
| F-9 | feat | Let agents wait for new messages | US4, US5 | The `AgentEvents` hub and the `wait` parameter on `agents.messages` and `get_agents_messages`. It resolves SH-006 on every MCP revision the server supports. |

- **Audience**: DDP subscriptions (F-10) already give push to a harness that speaks DDP, so A-1 serves harnesses that speak only MCP.
- **New files**: `apps/meteor/server/lib/agents/agentEvents/` (the hub). The MCP endpoint does not change.
- **Constitution**: The hub reads no model. The route passes the allowed rooms it already reads. No new exception.
- **Testing**: Unit tests for the hub, with `mockModel`. An API test calls `get_agents_messages` with `wait=10`, posts a mention, and expects the result within 1 s. A second test expects an empty result after the wait with no event. A third suspends the agent during a wait and expects no message. A manual run checks two instances.

### A-3 (2026-11-19): Outgoing webhook delivery

**Status**: Proposed, not scheduled. The steps above do not change, and F-5 still ships the poll. Research and decision: [research.md, A-3](research.md#a-3-2026-11-19-outgoing-webhook-delivery). Contracts: [contracts/agent-webhook.md](contracts/agent-webhook.md) and [contracts/rest-agents.md, A-3](contracts/rest-agents.md#amendment-a-3-webhook-url).

The registrant gives a webhook URL at registration. The server posts each message that the reply mode delivers, and each approval decision, to that URL with an HMAC signature. The agent replies on any entry point (FR-053).

If the team schedules it, two pull requests follow F-8. R-3 ships once if A-1 also ships.

| Step | Kind | Title | Stories | Content |
|------|------|-------|---------|---------|
| R-3 | refactor | Share the agent reply-mode filter | none | The same step as in A-1. |
| F-11 | feat | Post agent messages to a webhook | US2, US4, US5 | The `webhookUrl` field and its URL rules, the webhook secret and its rotation, the `afterSaveMessage` sender, the selection query and its partial index, and the send from the F-7 decision path. |

- **A-1 or A-3**: The two do not exclude each other. A-1 serves a harness with no public URL, for example a desktop client. A-3 serves a hosted harness. A-3 needs no held request and no new transport, but it delivers at best effort, so the harness still polls every 60 s.
- **New files**: `apps/meteor/server/lib/agents/webhook/` (the URL rules, the signature, the sender, and the callback). `packages/rest-typings/src/v1/agents.ts` gains the new fields.
- **Constitution**:
  - II: The selection query is `Agents.findAgentsWithWebhookByRoom`, and the URL write is `Agents.setAgentWebhook` ([data-model.md, A-3](data-model.md#amendment-a-3-webhook)).
  - VI: `agents.register` and `agents.update` keep their validated schemas, with the new fields.
  - V: The subsystem doc describes the sender, not a comment.
  - No new exception.
- **Security**: The sender keeps the SSRF check that outgoing integrations skip. Only `https` reaches a host off `SSRF_Allowlist`. The request carries no agent credential.
- **Testing**:
  - Unit tests for the signature, the URL rules, the per-agent cap, and the checks per send, with `mockModel`.
  - An API test with a local receiver on `SSRF_Allowlist`. It mentions the agent and expects one signed request within 1 s.
  - The same API test checks no request for a message off the allow list, for a non-mention in mention mode, for a suspended agent, and after the URL is cleared.
  - An API test with a receiver that fails twice, then expects the third try.
  - An API test that registers a URL to `127.0.0.1` off the allow list and expects `error-agent-webhook-url-refused`.
  - A manual run with two instances checks one request per message.
