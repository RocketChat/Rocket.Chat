# Data Model: Agent Registry

**Status**: Draft. Decisions 1 to 3 in [research.md](research.md) are confirmed:
access through roles, the agent fields in the user document, `bio` as the description,
and `user.active` tied to the agent status.

## Entities

### Agent (the user document, `users`)

Each agent is one user. The service creates it at Save draft, to reserve the username.

| Field | Type | Rule |
|-------|------|------|
| `type` | `'agent'` | The members list (FR-047) and the mention icon (FR-043) group on it. |
| `name`, `username`, avatar | existing | FR-009. `username` never changes (FR-012). |
| `bio` | existing | The description. 200 characters at most (FR-013). |
| `active` | `boolean` | True exactly when `agent.status` is `'active'`. |
| `roles` | existing | The agent's own roles. Not the access roles. |
| `services.resume.loginTokens[]` | existing | The agent token, as an `IPersonalAccessToken`. One per agent. `name`, `createdAt` and `lastTokenPart` cover the token row (FR-030). |
| `agent.status` | `'draft' \| 'active' \| 'disabled'` | FR-004. |
| `agent.noOwner` | `true`, optional | Set when the owner is deactivated (FR-060). Cleared when a new owner is assigned (FR-063). |
| `agent.ownerId` | `IUser['_id']` | Defaults to the creator (FR-014). |
| `agent.createdBy` | `IUser['_id']` | FR-027. |
| `agent.scope` | `'dms' \| 'channels' \| 'channels_and_dms'` | FR-019. |
| `agent.draftChannelIds` | `IRoom['_id'][]` | Empty when `scope` is `'dms'`. Saved while Draft (FR-040). |
| `agent.accessRoles` | `IRole['_id'][]` | Required. Always holds the agent's own role. See the access rules. |

`createdAt` and `_updatedAt` come from the user. `_updatedAt` drives the default sort (FR-006).

Indexes on `Users`, all partial on `type: 'agent'`:

- `{ 'agent.status': 1, _updatedAt: -1 }` for the list filter and default sort.
- `{ 'agent.ownerId': 1 }` to flag an owner's agents on deactivation (FR-060).
- `{ 'agent.accessRoles': 1 }` for the mention filter (FR-043).

Name and username search use the existing indexes.

Projections: `users.list` and `users.info` use allowlists, so `agent` stays hidden by default.
The agent admin endpoints add it.

### Agent access role (new role, `rocketchat_roles`)

The service creates one custom role per agent, with the agent.

| Field | Value |
|-------|-------|
| `_id` | Random, as for every custom role. `agent.accessRoles` stores this id. |
| `name` | `agent:<username>` |
| `scope` | `'Users'` |
| `description` | Empty, so the role is never public. |
| `hidden` | `true`. A new optional `IRole` field. `protected` stays reserved for built-in roles. |

Rules:

- No role list or role picker shows a `hidden` role: not Administration › Roles, not the user
  edit form, not any other screen that lists roles. So no screen offers an edit or delete for one.
- A user's role tags never show a `hidden` role on the message header, the user card, the user
  info panel in a room, or the OAuth consent screen. The admin screens are a deferred decision.
- Only the agent screen changes who holds the role. The role endpoints refuse holder changes to a `hidden` role.
- `roles.delete` refuses a `hidden` role. Only Delete agent removes it.
- The role holds no permissions. The permissions table hides every `hidden` role.
- Delete agent deletes the role and removes it from every user.

### Approval request (new, `rocketchat_agent_approvals`)

| Field | Type | Rule |
|-------|------|------|
| `_id` | `string` | |
| `agentId` | `IUser['_id']` | |
| `rid`, `tmid` | `string` | Where the card lives. |
| `msgId` | `string` | The card message. |
| `requestedBy` | `IUser['_id']` | The asker, the only approver (FR-053). |
| `action`, `effect` | `string` | What the card shows (FR-052). |
| `kind` | `'change_data' \| 'post_on_behalf' \| 'change_permissions' \| 'external_call'` | FR-051. |
| `state` | `'pending' \| 'approved' \| 'rejected' \| 'expired' \| 'cancelled'` | |
| `expiresAt` | `Date` | 10 minutes after the request (assumption). |
| `decidedAt`, `decidedBy` | `Date`, `IUser['_id']` | FR-054. |

`cancelled` is not in the spec's list. Disable needs it (FR-034).

Indexes: `{ agentId: 1, state: 1 }` to cancel on disable; `{ requestedBy: 1, state: 1 }`
for the badge (FR-064); `{ state: 1, expiresAt: 1 }` for the expiry job.

## Access rules

- `accessRoles` is a list of role ids. It always holds the agent's own `agent:<username>` role,
  and no save removes it.
- The form has two inputs. Roles picks the other roles. Users picks who holds the agent's own role.
- Anyone who can edit the agent may add any `scope: 'Users'` role that is not `hidden`.
- Every other role id names a role with `scope: 'Users'`. A save rejects room roles and `hidden` roles.
- The Roles picker never offers a `hidden` role, so it never offers another agent's role.
- To open the agent to everyone, the admin picks the built-in `user` role. Users who lack `user`
  stay out (F16).
- With no other roles and no holders of the agent's role, only the owner qualifies. Save draft
  and Activate both accept it.
- When an admin deletes a role, a background job removes its id from every agent. The delete
  does not wait for it. Until the job runs, the stale id grants nothing: no user holds a deleted role.

- The owner always qualifies, whatever `accessRoles` holds.
- Only human users qualify. An asker whose `type` is `'agent'`, `'bot'` or `'app'` never qualifies.
- A picked role applies to the guests who hold it.

**May user U use agent X?** U is human, and U is the owner or `accessRoles` shares an id with `U.roles`.

**Mention suggestions for U** (FR-043): one `Users` query,
`{ type: 'agent', $or: [{ 'agent.ownerId': U._id }, { 'agent.accessRoles': { $in: U.roles } }] }`.
The service skips the query for non-human askers. The status rules for
greyed-out agents (FR-057) apply on top.

## State transitions

| From | Event | To | `user.active` |
|------|-------|----|---------------|
| — | Save draft | `draft` | false |
| — | Activate on create | `active` | true |
| `draft` | Activate, owner active | `active`, joins `draftChannelIds` (FR-042) | true |
| `active` | Disable | `disabled`, pending approvals → `cancelled` | false |
| `disabled` | Activate, owner active | `active` | true |
| any | Owner deactivated | `disabled`, `noOwner: true`, pending approvals → `cancelled` | false |
| `disabled` + `noOwner` | Owner assigned | `disabled`, `noOwner` removed (FR-063) | false |
| `disabled` + `noOwner` | Activate | rejected (FR-063a) | false |
| any | Delete | user deactivated, token removed, access role deleted | false |

With `user.active` false, the existing login check refuses the token. That covers FR-033 and
FR-034 without new checks. Before implementation, check the room-ownership side effects of the
deactivation path ([research.md, Decision 3](research.md#decision-3--description-account-state-existing-roles-confirmed)).

## Open points

See [research.md](research.md#points-to-decide).
