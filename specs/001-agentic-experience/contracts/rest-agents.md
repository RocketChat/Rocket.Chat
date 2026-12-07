# Contract: REST endpoints `agents.*`

Every endpoint uses the validated `API.v1.get()` / `.post()` pattern, with request and response schemas in `packages/rest-typings/src/v1/agents.ts` (constitution VI). Every endpoint carries `authRequired: true`. The MCP catalog turns each agent endpoint into a tool ([mcp-tools.md](mcp-tools.md)). Entities: [data-model.md](../data-model.md).

## Common errors

| Error | HTTP | When |
|-------|------|------|
| `error-agent-room-not-allowed` | 403 | The agent posts in a room where it is not a member (FR-061). `details.roomId` names it. A read of a private room off the list fails with the route's own room error. |
| `error-agent-suspended` | 403 | The agent is suspended. |
| `error-agent-unlicensed` | 403 | The workspace lacks the AI license module. Every agent call gets it. `agents.register`, `agents.update`, `agents.suspend`, `agents.reactivate`, and `agents.credential.rotate` get it too (D-18, FR-060). |
| `error-agent-not-autonomous` | 403 | An agent outside autonomous mode calls `agents.post` (FR-028). |
| `error-agent-rate-limited` | 429 | Post 61 inside the window. `details.retryAfter` gives the seconds to wait. The `Retry-After` header carries the same value. |
| `error-not-an-agent` | 403 | A human calls an agent-only endpoint. |
| `error-agent-cannot-register` | 403 | An agent calls `agents.register`. |
| `error-license-user-limit-reached` | 400 | `agents.register` runs while the workspace has no free license seat (FR-059). |
| `error-agent-owner-not-allowed` | 400 | `agents.register` or `agents.update` names an owner without `register-agents`, or a non-human owner (FR-009, FR-045). `details.permission` holds `register-agents`. |
| `error-agent-approvers-required` | 400 | `agents.approvals.create` names no approvers, and the owner is not a joined member of the room (FR-030). The message tells the agent to name approvers who are room members. |
| `error-agent-invalid-blocks` | 400 | An agent message on any send path carries a block outside the allow list, an interactive element, or a malformed block (FR-057). `details.rejected` lists each one. |

The denial audit middleware writes an `agent.call.denied` event for `error-agent-room-not-allowed`, `error-agent-suspended`, `error-agent-rate-limited`, and a permission error that only the owner cap caused, at most once per agent per rule per minute (FR-017, D-17).

An agent reaches every endpoint below over REST or through its MCP tool (FR-053). The examples show the REST shapes.

## Human endpoints

These are regular management endpoints. The admin pages call them, and each one accepts a PAT like every other management endpoint. The MCP catalog holds none of them (D-8, D-21).

### `POST agents.register` (FR-007 to FR-013, FR-058)

Permission: `register-agents` and `manage-agents`. The caller must not be an agent. The workspace must hold the AI license module (D-18). The registration form on the Agents page (RP-5) calls it.

Request:

```json
{
  "username": "release-bot",
  "name": "Release Agent",
  "description": "Posts release notes and asks for deploy approval.",
  "replyMode": "mention",
  "ownerId": "<a human with register-agents>"
}
```

Response `200`:

```json
{
  "agent": { "_id": "…", "username": "release-bot", "ownerId": "…", "replyMode": "mention", "roles": ["agent"], "status": "active" },
  "credential": { "userId": "…", "token": "<shown once>" }
}
```

`ownerId` is required. The owner must be an active human whose roles hold `register-agents`, or the endpoint refuses with `error-agent-owner-not-allowed` (FR-009). The caller may name itself. The audit event records the caller as the actor and the owner in its data.

The new agent joins no default channel (FR-010).

An agent takes a license seat. The endpoint refuses with `error-license-user-limit-reached` when no seat is free (FR-059). Every agent gets the `agent` role (SH-009).

The OAuth branch and its token revocation (FR-056) wait for RP-2 (SH-005).

### `GET agents.owners.autocomplete?term=` (FR-009)

Permission: `register-agents`. It feeds the owner picker of the registration form and of the edit view.

```json
{ "items": [{ "_id": "…", "username": "dev", "name": "Dev Eloper" }] }
```

It lists at most 10 active humans whose roles hold `register-agents`, matched by name or username.

### `GET agents.list?searchTerm=&offset=&count=` (FR-044)

Permission: `manage-agents`. It feeds the Agents page. It does not refuse while the MCP server is off (FR-060).

```json
{ "agents": [{ "_id": "…", "username": "…", "name": "…", "active": true, "agent": { "ownerId": "…", "replyMode": "mention", "status": "active" } }], "count": 1, "offset": 0, "total": 1 }
```

`users.listByStatus` returns no agent unless the request asks for `type: 'agent'` (FR-044, D-21).

### `GET agents.info?agentId=` (FR-005)

Permission: none beyond `authRequired`. The response holds the info panel data. The caller must be allowed to see the user under the existing user rules.

```json
{ "agent": { "_id": "…", "username": "…", "name": "…", "description": "…", "owner": { "_id": "…", "username": "…", "name": "…" } , "roles": ["agent"], "replyMode": "mention", "status": "active" } }
```

`owner` is `null` when the owner was deleted.

### `POST agents.update` (FR-020, FR-021, FR-024, FR-045, FR-061)

Permission: `manage-agents`.

```json
{ "agentId": "…", "description": "…", "ownerId": "…", "replyMode": "ambient", "roomIds": ["GENERAL", "…"] }
```

Every field except `agentId` is optional. A new `ownerId` follows the rule of `agents.register` (FR-045). `roomIds` is the wanted room set. The endpoint adds the agent to each room it is not a member of and removes it from each room outside the set, with the caller as the actor, before the response returns. The membership is the allow list, so no other field stores it. A direct message id is refused.

## Agent room membership (FR-062 to FR-064)

No new endpoint. Every existing path that adds a member (`channels.invite`, `groups.invite`, `/invite`, team adds, room creation with members, a group direct message, and the rest in [research.md, D-19](../research.md#d-19-who-adds-an-agent-to-a-room-fr-062-to-fr-064)) refuses an agent target unless the caller holds `manage-agents`:

```json
{ "success": false, "errorType": "error-agent-add-not-allowed", "details": { "permission": "manage-agents", "agentId": "…", "roomId": "…" } }
```

Status `403` on REST. A DDP method returns the same error. Room creation fails as a whole. An automated path with no actor skips the agent and writes the audit entry.

Every existing path that removes a member works for an agent, under its existing permission (FR-063).

### `POST agents.suspend`, `POST agents.reactivate` (FR-046, FR-047)

Permission: `manage-agents`. Body: `{ "agentId": "…" }`. The owner gets no access in this iteration (SH-011).

### `POST agents.credential.rotate`, `POST agents.credential.revoke` (FR-018, FR-052)

Permission: `manage-agents`. Body: `{ "agentId": "…" }`. The owner gets no access in this iteration (SH-011). Rotate returns `{ "credential": { "userId": "…", "token": "<shown once>" } }`.

### `POST agents.delete` (FR-046)

Permission: `manage-agents`. Body: `{ "agentId": "…" }`. The agent messages stay, the same as for any deleted user.

## Agent endpoints

The caller must be an agent. `agentGuard` checks the license and the suspension first.

### `GET agents.me` (FR-041)

Always in scope.

```json
{ "agent": { "_id": "…", "owner": { "_id": "…", "username": "…" }, "roles": ["agent"], "effectivePermissions": ["…"], "replyMode": "mention", "allowedRooms": [{ "_id": "…", "name": "…", "t": "c" }] } }
```

`effectivePermissions` lists each permission of the agent's roles that the owner also holds, in the global scope (FR-015). A room-scoped check can differ. `allowedRooms` lists the rooms where the agent is a member, direct messages excluded (FR-061).

### `GET agents.messages?since=&count=` (FR-025, FR-034, FR-042, FR-049)

- `since`: an ISO date. Default: now minus 60 s.
- `count`: 1 to 100. Default: 50.

```json
{
  "messages": [{ "_id": "…", "rid": "…", "tmid": "…", "msg": "…", "u": { "_id": "…", "username": "…" }, "ts": "…", "agent": false }],
  "approvals": [{ "_id": "…", "state": "approved", "decidedBy": { "_id": "…", "username": "…" }, "decidedAt": "…" }],
  "cursor": "2026-11-18T20:00:00.000Z"
}
```

The response may repeat an item near the cursor. The harness removes repeats by `_id`. The harness polls every 2 s.

### `POST agents.reply` (FR-026, FR-027)

```json
{ "msgId": "…", "text": "…", "blocks": [{ "type": "section", "text": { "type": "mrkdwn", "text": "*Build 7.4.1* passed" } }] }
```

`blocks` is optional (FR-057). Allowed: the blocks `section`, `context`, `divider`, `header`, `image`, and `markdown`, and the elements `plain_text`, `mrkdwn`, and `image`. A `section` accessory must be an `image`. `text` is required with blocks too. A refusal:

```json
{ "success": false, "errorType": "error-agent-invalid-blocks", "details": { "rejected": [{ "index": 1, "type": "actions", "reason": "type-not-allowed" }, { "index": 2, "type": "section", "reason": "interactive", "path": "$input[2].accessory", "expected": "image" }] } }
```

`reason` is `interactive`, `type-not-allowed`, or `invalid`. `path` and `expected` come from the UiKit validator.

The server picks the place:

- In a direct message, the reply goes to the conversation.
- In a room with threads enabled, the reply goes to the thread of the message, or of its root.
- In a room with threads disabled, the reply goes to the main timeline.

The response returns the posted message. The FR-050 counter applies.

### `POST agents.post` (FR-028)

```json
{ "roomId": "…", "text": "…", "blocks": [] }
```

`blocks` follows the rules of `agents.reply`.

Only an agent in autonomous mode may call it. Others get `error-agent-not-autonomous`. The FR-050 counter applies.

### `POST agents.approvals.create` (FR-029, FR-030)

```json
{ "roomId": "…", "request": "Deploy 7.4.1 to production?", "approverIds": ["…"], "expiresAt": "2026-11-18T22:00:00.000Z" }
```

`approverIds` and `expiresAt` are optional. With no approvers, the owner is the only approver. If the owner is not a joined member of the room, the endpoint refuses with `error-agent-approvers-required` and posts nothing. The response returns `{ "approval": { "_id": "…", "mid": "…", "state": "pending" } }`. The FR-050 counter applies.

### `GET agents.approvals.info?approvalId=` (FR-034)

Returns the approval of the calling agent. Another agent gets `404`.

## Agents on other routes

An agent may call any REST route (FR-053). Each route keeps its own checks, under the owner cap and the room pre-check (D-3). The `agents.*` human endpoints need `register-agents` or `manage-agents`, which the agent role does not hold, and `agents.register` also refuses an agent caller.

## Amendment A-3: webhook URL

**Status**: Proposed ([plan.md, A-3](../plan.md#a-3-2026-11-19-outgoing-webhook-delivery)). The outbound request: [agent-webhook.md](agent-webhook.md).

- `POST agents.register` takes an optional `webhookUrl`. With it, the response adds `"webhook": { "url": "…", "secret": "<shown once>" }`.
- `POST agents.update` takes `webhookUrl`: a URL sets or changes it, and `null` clears it. A new URL keeps the secret. A first URL creates a secret, and the response returns it once.
- `POST agents.credential.rotate` also rotates the webhook secret when the agent has a URL. The response adds `"webhook": { "secret": "<shown once>" }`.
- `GET agents.info` and `GET agents.me` return `webhookUrl`, never the secret.

New errors:

| Code | When |
|------|------|
| `error-agent-webhook-url-refused` | The URL is not `https` and its host is not on `SSRF_Allowlist`, or the SSRF check refuses it. |
