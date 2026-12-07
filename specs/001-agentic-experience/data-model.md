# Data Model: Agent Identity and Access

Phase 1 output for [plan.md](plan.md). Decisions: [research.md](research.md).

Every read and write goes through a named model method (constitution II). The method names below are the ones the tasks add to `I<Name>Model` in `packages/model-typings`.

## Agent (`IAgent`, an `IUser` with `type: 'agent'`)

`IAgent` in `packages/core-typings` extends `IUser`. It narrows `type` to `'agent'` and adds the required `agent` field. `IUser` gets no agent field.

The agent reuses the `users` collection. The existing fields `_id`, `username`, `name`, `avatarETag`, `roles`, `active`, `createdAt`, and `services.resume.loginTokens` keep their meaning.

| Field | Type | Rules |
|-------|------|-------|
| `type` | `'agent'` | Only `AgentService.register` sets it. No REST or method input can set it (FR-004, FR-011). |
| `roles` | `string[]` | Always `['agent']`. The role guard blocks any change (D-14). |
| `agent.ownerId` | `string \| null` | The human the admin picks on the registration form (FR-009). The owner must be an active human whose roles hold `register-agents`. Only an admin can change it, under the same rule (FR-045). `null` after the owner is deleted (D-11). |
| `agent.description` | `string` | 1 to 500 characters. |
| `agent.replyMode` | `'mention' \| 'ambient' \| 'autonomous'` | Required (FR-024). |
| `agent.status` | `'active' \| 'suspended'` | Default `active` (FR-046). |
| `agent.postWindow` | `{ start: Date; count: number }` | The FR-050 counter (RQ-3). Internal. No endpoint returns it. |
| `agent.denialAuditAt` | `{ 'owner-cap'?: Date; room?: Date; suspended?: Date; rate?: Date }` | The last audited denial per rule (FR-017, D-17). Internal. No endpoint returns it. |

### State transitions

```text
register ──▶ active ──suspend──▶ suspended
               ▲                     │
               └──────reactivate─────┘
active | suspended ──delete──▶ (removed; messages stay)
```

Credential state, independent of the agent status:

```text
issued ──rotate──▶ issued (new secret; old secret fails)
issued ──revoke──▶ none ──rotate──▶ issued
```

### Agents model methods (new)

The `Agents` model (`AgentsRaw extends UsersRaw`, interface `IAgentsModel extends IUsersModel`) reads and writes the `users` collection. Every agent method lives on `Agents`, not on `Users`, so the generic user surface gains no agent method. Each `Agents` method matches `type: 'agent'`.

| Method | Purpose |
|--------|---------|
| `insertAgent(doc)` | Creates the agent user. It writes `type` and `roles` itself, and never calls `Accounts.insertUserDoc` or `saveUser`. Those paths force `type: 'user'`, add the default roles, and join the default channels. |
| `findOneAgentById(id, options)` | Reads an agent by id. It matches `type: 'agent'` only. |
| `findAgentsByOwnerId(ownerId, options)` | Lists the agents of an owner. |
| `updateAgentSettings(id, { description?, ownerId?, replyMode? })` | Applies an admin edit. |
| `setAgentStatus(id, status)` | Suspends or reactivates. |
| `unsetAgentOwnerByOwnerId(ownerId)` | Runs on owner deletion (D-11). |
| `replaceAgentCredential(id, hashedToken)` | Removes every login token and adds one PAT (rotation). The PAT `createdAt` is the credential issue date. |
| `incrementAgentPostCount(id, windowStart)` | Counts a post inside the window atomically, and returns the new count. It resets the count when the window changes. |
| `claimAgentDenialAuditSlot(id, rule, now)` | Sets `agent.denialAuditAt.<rule>` to `now` only when it is unset or older than 60 s. It returns `true` when it wrote (D-17). |
| `findOneAgentOwnerById(id, options)` | Reads `agent.ownerId` for the owner cap (D-3). |
| `findPaginatedAgents(searchTerm, options)` | Lists the agents for the Agents page, matched by name or username (D-21). |
| `findAgentIds(options)` | Lists every agent id, for the forced logout when the license loses the AI module (D-18). |

Revocation reuses `unsetLoginTokens(userId)`, inherited from `UsersRaw`.

### Users model method (new)

| Method | Purpose |
|--------|---------|
| `findActiveHumansInRolesByTerm(roles, term, options)` | Lists the owner candidates: active users in one of the roles whose type is not `agent`, `bot`, or `app`, matched by name or username (FR-009, D-21). The endpoint reads the roles that hold `register-agents` first, with the existing `Permissions.findOneById`. |
| `findPaginatedUsersByStatus({ status, hasLoggedIn, type, excludeTypes, searchTerm, searchEmails, roles, inactiveReason, statusManagement }, options)` | R-5 moves the admin user list filter here from `apps/meteor/server/api/lib/users.ts`. F-4 adds `excludeTypes`, which matches users whose type is not in the list. `users.listByStatus` passes `['agent']` when the request names no type (FR-044, D-21). |

## Room allow list (FR-061)

The agent has no allow list field. The allow list is the set of its subscriptions whose `status` is not `INVITED` (D-5). It is empty at registration (FR-010), because `Agents.insertAgent` joins no default channel (PQ-1).

| Read | Method |
|------|--------|
| The room check per call | `Subscriptions.findOneByRoomIdAndUserId(rid, agentId, { projection: { status: 1 } })` (existing) |
| The rooms for `agents.messages` and `agents.me` | `Subscriptions.findByUserId(agentId, { projection: { rid: 1, status: 1 } })` (existing). The endpoint drops the `INVITED` rows. |
| The agent members of a room at deletion (FR-064) | `Agents.findAgentIds()`, then `Subscriptions.findByRoomIdAndUserIds(rid, agentIds, { projection: { 'u._id': 1 } })` (existing). The read scales with the agent count, not the room size. |

Only an actor with `manage-agents` adds an agent to a room (FR-062, D-19). Any member remover may remove one (FR-063).

## Agent role and permissions

| Item | Kind | Default holders |
|------|------|-----------------|
| `agent` | Protected role, scope `Users` | Agents only |
| `register-agents` | Permission | `admin`. Every agent owner holds it (FR-009). |
| `manage-agents` | Permission | `admin`. It gates the Agents page and every lifetime control (FR-044, FR-046). |
| `access-mcp` | Existing permission | Add `agent` |
| `view-joined-room`, `view-d-room` | Existing permissions | Add `agent` |
| `manage-own-credentials` | New permission | Every built-in role, such as `user`, `bot`, `app`, `guest`, `admin`, and `anonymous`. No custom role. Not `agent` (FR-066, D-22). |
| `manage-own-profile` | New permission | The same roles. Not `agent` (FR-067, D-22). |

The agent role holds no other permission. In particular it does not hold `view-c-room`, so an agent reads a public channel it did not join only after an admin grants that permission to the role (FR-022). It does not hold `view-outside-room`, `view-room-administration`, `create-c`, `create-p`, `create-d`, or any user-management, ban, mute, archive, or room-settings permission (FR-043).

## Effective scope (computed per check, never stored)

```text
agentHasPermission(agent, permission, scope) =
  the agent role holds permission in scope
  ∧ agent.agent.ownerId is set
  ∧ the owner holds permission in scope
```

The `Authorization` service applies it in `hasPermission`, `hasAllPermission`, and `hasAtLeastOnePermission` for a subject whose roles hold `agent` (D-3). It applies on every entry point.

Room rules (FR-022, FR-061):

| Action | Rule | Where |
|--------|------|-------|
| Read a private room or a direct message | The agent holds a subscription whose `status` is not `INVITED`. | `canAccessRoom` pre-check |
| Read a public channel | The platform rules, as for any user. | `canAccessRoom` |
| Post | The agent holds a subscription whose `status` is not `INVITED`. | `agentSendCheck` in the shared send path |
| Join | Refused unless the actor holds `manage-agents`. | The FR-062 check (D-19) |

## Entry points (FR-053, FR-054)

| Entry point | Agent credential | Check |
|-------------|------------------|-------|
| `POST /api/v1/mcp` | Accepted while `MCP_Enabled` is on | The MCP route checks, then the REST checks on each loopback call. |
| Any other REST route | Accepted | `agentGuard` (license, suspension, call cap), then the route's own checks under D-3. |
| REST `login`, the login screen | Refused | `canAgentLogIn` (D-13). |
| DDP `login` with `resume` | Accepted | `canAgentLogIn` (D-13). |
| DDP methods and subscriptions | Accepted | The method's or the publication's own checks under D-3. |

## AgentApproval (new collection `rocketchat_agent_approvals`)

| Field | Type | Rules |
|-------|------|-------|
| `_id` | `string` | |
| `agentId` | `string` | The agent that posted the card. |
| `rid` | `string` | It must pass the room check. |
| `mid` | `string` | The message that carries the card. |
| `request` | `string` | 1 to 2000 characters. |
| `approverIds` | `string[]` | Defaults to `[agent.ownerId]` when the owner is a joined member of the room. Otherwise the create is refused (FR-030). It must not be empty. |
| `expiresAt` | `Date \| null` | Optional (FR-029). |
| `state` | `'pending' \| 'approved' \| 'rejected' \| 'expired'` | |
| `decidedBy` | `string \| null` | |
| `decidedAt` | `Date \| null` | |
| `_updatedAt` | `Date` | Feeds the `agents.messages` events. |

Indexes: `{ agentId: 1, _updatedAt: 1 }`, and `{ state: 1, expiresAt: 1 }` for the expiry sweep.

```text
pending ──approve──▶ approved
pending ──reject───▶ rejected
pending ──expiry───▶ expired
```

Every transition leaves `pending` through one atomic update that matches `state: 'pending'`. The first decision wins (FR-032).

### AgentApprovals model methods

| Method | Purpose |
|--------|---------|
| `insertOne` (base) | Creates the card. |
| `findOneById` (base) | Reads one card. |
| `decideIfPending(id, state, userId, now)` | Approves or rejects only a pending card whose expiry has not passed. It returns the updated document or `null`. |
| `findPendingExpiredBefore(now, options)` | Lists cards for the sweep. |
| `expireIfPending(id, now)` | Marks one card expired. |
| `findByAgentIdUpdatedAfter(agentId, since, options)` | Feeds the decision events of `agents.messages`. |

## Message fields

| Field | Type | Rules |
|-------|------|-------|
| `IMessage.agent` | `true \| undefined` | The shared send path sets it on every agent post and keeps it on an edit, on every send path (D-3, D-7). The badge reads it. |
| `IMessage.blocks` | `MessageSurfaceLayout \| undefined` | Existing field. On an agent message it holds any block that the platform accepts for every user. The block allow list waits (FR-057, SH-016). |

*Deferred 2026-12-07 (SH-016):* the next iteration allows only these types in an agent message (`AGENT_BLOCK_TYPES`, a code constant next to `validateAgentBlocks`): the blocks `section`, `context`, `divider`, `header`, `image`, and `markdown`, and the elements `plain_text`, `mrkdwn`, and `image`. A `section` accessory must be an `image`.

### Messages model methods (new)

| Method | Purpose |
|--------|---------|
| `findVisibleByRoomIdsAfterTimestamp(rids, ts, options)` | Feeds `agents.messages`. It uses the `{ rid: 1, ts: 1, _updatedAt: 1 }` index. |

The reply-mode filter (D-10) runs in the endpoint, not in the model.

## Audit events (`ServerEvents`, typed keys in `IServerEvents`)

| Key | Data | Actor |
|-----|------|-------|
| `agent.registered` | agent id, owner id, reply mode | the admin who registered it |
| `agent.updated` | agent id, changed fields with old and new values | admin |
| `agent.credential.rotated` | agent id | admin |
| `agent.credential.revoked` | agent id | admin |
| `agent.suspended`, `agent.reactivated` | agent id | admin |
| `agent.deleted` | agent id | admin |
| `agent.call.denied` | agent id, entry point (`rest`, `mcp`, `ddp-method`), route or method, rule (`owner-cap`, `room`, `suspended`, `rate`), the missing permission or the room id | system. At most one per agent per rule per minute (FR-017, D-17). |
| `agent.approval.created` | approval id, agent id, room id | the agent |
| `agent.approval.decided` | approval id, decision | the approver |
| `agent.approval.expired` | approval id | system |
| `agent.room.added` | agent id, room id, path | the user who added the agent (FR-064) |
| `agent.room.removed` | agent id, room id, path (`kick`, `leave`, `agents.update`, `room-deleted`) | the user who removed the agent, or the user who deleted the room |
| `agent.room.add.refused` | agent id, room id, path, missing permission (`manage-agents`) | the user who tried, or system for a path with no actor |

## Candidate C-1: derived counters

**Status**: To evaluate. The current design (RQ-3, D-17) stays in force until a decision.

`agent.postWindow` and `agent.denialAuditAt` write to the user document. Each write bumps `_updatedAt`, so every agent post reaches the clients' user sync. The candidate drops both fields, and their methods `incrementAgentPostCount` and `claimAgentDenialAuditSlot`, and derives each value from data the server already writes.

| Value | Derived from | Index |
|-------|--------------|-------|
| Posts in the FR-050 window | Count the agent's messages with `ts` in the last 60 s. `retryAfter` comes from the oldest one. | New partial index `{ 'u._id': 1, ts: 1 }` where `agent: true`. It reads at most 60 keys per check. |
| The last denial audit per rule (FR-017) | The last `agent.call.denied` event for the agent and the rule in `ServerEvents`. | Existing `{ t: 1, 'u.username': 1, ts: -1 }`. It requires the agent as the event actor instead of "system". |

Trade-offs:

- Neither check is atomic. Concurrent posts can exceed 60 by a few, and two instances can each write a denial entry in the same minute.
- The post window slides instead of resetting each minute.
- The existing single-field indexes `{ ts: 1 }` and `{ 'u._id': 1 }` do not suffice. The first scans every workspace message from the last minute. The second scans the agent's whole history. A `hint` to `{ ts: 1 }` is the fallback if the new index is refused.

## Amendment A-3: webhook

**Status**: Proposed ([plan.md, A-3](plan.md#a-3-2026-11-19-outgoing-webhook-delivery)).

| Field | Type | Rules |
|-------|------|-------|
| `agent.webhook` | `{ url: string; secret: string } \| undefined` | Set at registration or by `agents.update`. The server needs the plain secret to sign, so it stores it as is. No endpoint returns the secret after its creation or rotation. Every read for an endpoint projects it out. |

| Method | Purpose |
|--------|---------|
| `setAgentWebhook(id, webhook)` | Sets or clears `agent.webhook`. |
| `setAgentWebhookSecret(id, secret)` | Replaces the secret at rotation. |
| `findActiveAgentIdsWithWebhook(options)` | Lists the agents with a webhook that are both `active: true` and `agent.status: 'active'`. The sender caches the result on each instance and refreshes it on each agent change. |

The sender then reads `Subscriptions.findByRoomIdAndUserIds(rid, agentIds)` (existing) to keep the agents that are members of the room (FR-061). Index: `{ type: 1 }` with a partial filter on `agent.webhook` existing. Most saved messages have no agent with a webhook, so the sender skips the read.

Audit: `agent.updated` records a webhook change with the old and new URL, never the secret.
