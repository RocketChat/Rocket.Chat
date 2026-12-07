# Contract: Administration › Agents REST API

**Scope**: the endpoints the Administration › Agents screen calls (FR-001 to FR-042,
FR-060 to FR-063a). In-room behavior, approvals and mentions are out of scope.

**Status**: Draft. Every choice in this file is an agent's choice until a person confirms it.
The open choices are listed in [research.md](../research.md#contracts--choices-to-confirm).

## Common rules

- All endpoints live in `apps/meteor/ee/server/api/agents/`, use the validated
  `API.v1.get()`/`.post()` pattern, and export their types through `Endpoints`, as
  `ee/server/api/abac/` does.
- All endpoints set `authRequired: true` and `license: ['chat.rocket.ai']`, the license add-on.
  It is an external module, so `LicenseModule` needs no change.
- **Caller rights** (FR-023):
  - `manage-agents` (a new permission, granted to `admin`) may call every endpoint.
  - The agent's owner may call every endpoint that takes an `agentId`, except `agents.list`.
  - The service checks owner rights, because `permissionsRequired` cannot express them.
- **2FA** (FR-028): the endpoints marked 2FA set `twoFactorRequired: true`. The client sends
  the code through the existing two-factor flow (`x-2fa-code` and `x-2fa-method` headers).
- **Errors**: the existing 400 shape `{ success: false, error, errorType, details }`.
  `errorType` holds a code from [Error codes](#error-codes).
- **Agent id**: `agentId` is the agent user's `_id`.

## Shared types

These types go in `packages/core-typings/src/IAgent.ts`.

```ts
type AgentStatus = 'draft' | 'active' | 'disabled';
type AgentScope = 'dms' | 'channels' | 'channels_and_dms';

// Request form of access. The server turns it into `agent.accessRoles`.
type AgentAccessInput =
	| { type: 'all' }
	| {
			type: 'roles';
			includeAgentRole: boolean; // the agent:<username> role (FR-021)
			roleIds: IRole['_id'][]; // other roles, scope 'Users' only
	  };

type AgentUserRef = Pick<IUser, '_id' | 'username' | 'name'> & { active: boolean };

type AgentListItem = {
	_id: string;
	name: string;
	username: string;
	avatarETag?: string;
	status: AgentStatus;
	noOwner?: true; // FR-004, FR-060
	hasToken: boolean; // false shows "No token" (FR-004)
	scope: AgentScope;
	channelsCount: number;
	owner: AgentUserRef | null; // null when the owner user no longer exists
	_updatedAt: string;
};

type AgentDetails = Omit<AgentListItem, 'hasToken' | 'channelsCount'> & {
	bio: string; // the description, 200 characters at most (FR-013)
	createdAt: string;
	createdBy: AgentUserRef | null;
	channels: Pick<IRoom, '_id' | 'name' | 'fname' | 't'>[];
	access:
		| { type: 'all' }
		| {
				type: 'roles';
				agentRole: { _id: string; name: string; usersCount: number } | null;
				roles: Pick<IRole, '_id' | 'name' | 'description'>[]; // other roles
		  };
	token: { name: string; createdAt: string; lastTokenPart: string } | null; // FR-030
};

// Returned once, never again (FR-029, SC-006).
type AgentCredentials = { userId: string; token: string };
```

## Endpoints

| Endpoint | Method | 2FA | Stories |
|----------|--------|-----|---------|
| `agents.list` | GET | no | FR-001 to FR-008 |
| `agents.info` | GET | no | FR-012, FR-027, FR-030, FR-062 |
| `agents.create` | POST | yes | FR-009 to FR-018, FR-028, FR-042 |
| `agents.update` | POST | no | FR-016, FR-026, FR-063 |
| `agents.activate` | POST | no | FR-036, FR-042, FR-063a |
| `agents.disable` | POST | no | FR-034, FR-035 |
| `agents.delete` | POST | no | FR-037 to FR-039 |
| `agents.agentRole.users` | GET | no | FR-022 |
| `agents.token.generate` | POST | yes | FR-028, FR-029 |
| `agents.token.regenerate` | POST | yes | FR-031 |
| `agents.token.revoke` | POST | yes | FR-032 |

### `GET agents.list`

Caller: `manage-agents` only.

Query (`ajvQuery`, with the shared pagination properties):

| Field | Type | Rule |
|-------|------|------|
| `text` | `string`, optional | Matches `name` or `username`, case-insensitive (FR-005). |
| `status` | `AgentStatus[]`, optional | FR-005. |
| `ownerId` | `string`, optional | FR-005. |
| `sort` | JSON, optional | Keys `_updatedAt`, `name`, `status`. Default `{ _updatedAt: -1 }` (FR-006). |
| `count`, `offset` | `number`, optional | Shared pagination. |

200:

```ts
PaginatedResult<{ agents: AgentListItem[]; activeCount: number }>
// total: every agent; activeCount: agents with status 'active' (FR-007)
```

`total` and `activeCount` ignore the filters, so the header counts stay fixed while the
admin searches.

### `GET agents.info`

Query: `{ agentId: string }`. 200: `{ agent: AgentDetails }`.

### `POST agents.create` (2FA)

Caller: `manage-agents` only. The service creates the user, the `agent:<username>` role and
the token in one call. 2FA covers the first token (FR-028).

Body:

| Field | Type | Rule |
|-------|------|------|
| `name` | `string` | 1 or more characters. |
| `username` | `string` | The existing username pattern. Unique (FR-011). The client suggests it from `name` (FR-010). |
| `bio` | `string`, optional | `maxLength: 200` (FR-013). |
| `ownerId` | `string`, optional | Defaults to the caller (FR-014). Must be an active human user. |
| `scope` | `AgentScope` | FR-019. |
| `channelIds` | `string[]` | `maxItems: 100`. Must be empty when `scope` is `'dms'`. |
| `access` | `AgentAccessInput` | FR-021. |
| `agentRoleUserIds` | `string[]`, optional | `maxItems: 100`. First holders of the agent role. Requires `includeAgentRole`. |
| `activate` | `boolean` | `false` is Save draft, `true` is Activate (FR-015). |

Rules:

- `activate: true` also requires the rules of `agents.activate`.
- A draft saves its channels and joins none (FR-040).

200:

```ts
{ agent: AgentDetails; credentials: AgentCredentials; joinedChannelsCount: number }
// joinedChannelsCount is 0 for a draft; the toast uses it (FR-018, FR-042)
```

The avatar uses the existing `users.setAvatar` with `userId`, after the create.

### `POST agents.update`

Body: `{ agentId: string }` plus any of `name`, `bio`, `ownerId`, `scope`, `channelIds`,
`access`, `agentRole`.

| Field | Type | Rule |
|-------|------|------|
| `agentRole` | `{ add?: string[]; remove?: string[] }`, optional | User ids, `maxItems: 100` each. Changes who holds the agent role (FR-022). |
| `ownerId` | `string`, optional | An active human user. Clears `noOwner`. The status stays (FR-063). |
| `access`, `agentRole` | | Only the owner or `manage-agents` (FR-022). The other fields follow the common rights. |

`username` is not accepted (FR-012). On an active agent, a removed channel makes the agent
leave it, and an added channel makes it join.

200: `{ agent: AgentDetails }`.

### `POST agents.activate`

Body: `{ agentId: string }`.

Rejects when the agent has `noOwner` (FR-063a) or when the access resolves to nobody.
An agent may activate with a channel scope and no channels.

200: `{ agent: AgentDetails; joinedChannelsCount: number }` (FR-036, FR-042).

### `POST agents.disable`

Body: `{ agentId: string }`. The client asks for confirmation first (FR-034).
The service sets the status, deactivates the user and cancels pending approvals.

200: `{ agent: AgentDetails }`.

### `POST agents.delete`

Body: `{ agentId: string; confirmUsername: string }`.

The server compares `confirmUsername` with the agent's username and rejects a mismatch (FR-037).
The service deactivates the user, removes the token, deletes the agent role and removes it from
every user. Messages stay (FR-038).

200: `{ success: true }`.

### `GET agents.agentRole.users`

Query: `{ agentId: string }` plus `text`, `count`, `offset`.

200: `PaginatedResult<{ users: AgentUserRef[] }>`.

### `POST agents.token.generate` (2FA)

Body: `{ agentId: string }`. Rejects when a token exists. 200: `{ credentials: AgentCredentials }`.

### `POST agents.token.regenerate` (2FA)

Body: `{ agentId: string }`. Rejects when no token exists. The old token stops at once (FR-031).
200: `{ credentials: AgentCredentials }`.

### `POST agents.token.revoke` (2FA)

Body: `{ agentId: string }`. Removes the token and keeps the settings (FR-032). 200: `{ success: true }`.

## Error codes

| `errorType` | When | `details` |
|-------------|------|-----------|
| `error-agent-not-found` | `agentId` names no agent, or a draft the caller cannot see (FR-017). | |
| `error-agent-not-allowed` | The caller is neither the owner nor holds `manage-agents`. | |
| `error-agent-username-taken` | FR-011. | `{ field: 'username', username }` |
| `error-agent-invalid-field` | A field fails a service rule (FR-016). | `{ field }`, the body key the form focuses |
| `error-agent-invalid-role` | A role id is unknown or has a scope other than `'Users'`. | `{ field: 'access', roleIds }` |
| `error-agent-invalid-owner` | The owner is inactive, not human, or unknown. | `{ field: 'ownerId' }` |
| `error-agent-no-owner` | Activate on an agent flagged `noOwner` (FR-063a). | |
| `error-agent-no-access` | Activate with access that resolves to nobody. | `{ field: 'access' }` |
| `error-agent-invalid-status` | The action does not fit the current status, for example Disable on a draft. | `{ status }` |
| `error-agent-token-exists` | Generate when a token exists. | |
| `error-agent-no-token` | Regenerate when no token exists. | |
| `error-agent-confirm-mismatch` | Delete with the wrong username (FR-037). | |

The client maps each code to a translation key in `en.i18n.json`.

## Existing endpoints the screen reuses

| Need | Endpoint |
|------|----------|
| Live username check while the admin types | `users.checkUsernameAvailability` |
| Owner picker | `users.autocomplete` |
| Channel picker | `rooms.autocomplete.adminRooms` |
| Role picker | `roles.list`, filtered to `scope: 'Users'`, without other agents' roles |
| Avatar | `users.setAvatar` with `userId` |
