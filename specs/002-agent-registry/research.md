# Research: Agent Registry — Data Model

**Scope**: This round covers only where the agent data lives and how access works.
Contracts, UI and the reply pipeline come in a later round.

## Facts from the codebase

| # | Fact | Evidence |
|---|------|----------|
| F1 | The `username` index is not unique. Uniqueness comes from an availability check on `Users`. | `packages/models/src/models/Users.ts:113`, `apps/meteor/server/lib/users/checkUsernameAvailability.ts` |
| F2 | A personal access token already lives in the user document, with `name`, `createdAt` and `lastTokenPart`. | `packages/core-typings/src/IUser.ts:17` (`IPersonalAccessToken`) |
| F3 | `IUser.type` is a free string. `'bot'` and `'app'` already exist, and presence treats both as service users. | `IUser.ts:214`, `ee/packages/presence/src/lib/presenceEngine.ts:240` |
| F4 | Precedent for embedding: Omnichannel agents keep `statusLivechat` and `livechat` in the user document. App users keep `appId`. | `packages/core-typings/src/ILivechatAgent.ts:9`, `Users.ts:82` |
| F5 | Precedent for a side collection: Omnichannel keeps department membership in `LivechatDepartmentAgents`. | `packages/models/src/models/LivechatDepartmentAgents.ts` |
| F6 | Every user update broadcasts `watch.users` with the diff. The streamer sends it to the user's own sessions as `userData`. | `apps/meteor/server/lib/notifyListener.ts:378`, `packages/streamer/src/listeners.module.ts:381` |
| F7 | `users.list` and `users.info` use allowlist projections. A new subdocument stays hidden unless someone adds it. | `apps/meteor/server/api/v1/users.ts:661`, `apps/meteor/server/lib/users/getFullUserData.ts:145` |
| F8 | The `Users` model applies a default projection that hides `__rooms` and `roomRolePriorities` from reads without a projection. | `Users.ts:46`, `packages/models/src/models/BaseRaw.ts:169` |
| F9 | A model must not call another model. A service joins data from two models. | Constitution II, `docs/database-access.md` |
| F10 | The user document already has `name`, `username`, `bio`, avatar, `active`, `createdAt` and `roles`. | `IUser.ts:211` |
| F11 | Access data on the user describes the user itself: `roles`, `abacAttributes`, `__rooms`. The rule lives on the object: `permission.roles`, the room's ABAC attributes. | `IUser.ts:213`, `IUser.ts:292`, `packages/authorization/src/Authorization.ts:205` |
| F12 | `user.roles` holds role `_id`s of `scope: 'Users'` roles only. Room roles live in `subscriptions.roles`. | `Authorization.ts:214` |
| F13 | Custom roles get a random `_id`. | `packages/models/src/models/Roles.ts:225` (`createWithRandomId`), `apps/meteor/ee/server/lib/roles/insertRole.ts:23` |
| F14 | A role with a non-empty description counts as public. | `Authorization.ts:175` |
| F15 | Anyone with `access-permissions` can add users to any role. | `apps/meteor/server/api/v1/roles.ts:157` |
| F16 | Admins can change the default roles of new users, so not every user holds `user`. | `apps/meteor/server/settings/accounts.ts:405` |

## The user document exists in all options

An agent posts messages, joins rooms, appears in mentions and logs in with a token.
All of that needs a user. A draft agent also needs its username reserved (F1).
So the service creates the user at Save draft. The user carries `type: 'agent'`, the name,
username, avatar and the token (F2).

The question is narrower: where do the agent-only fields live?

## Decision 1 — Access through roles (confirmed)

**Decision**: The agent holds `accessRoles`, a required array of role `_id`s.

- The array holds `_id`s of `scope: 'Users'` roles (F12). A user may use the agent when
  `user.roles` contains one of them.
- The array always holds the agent's own `agent:<username>` role (confirmed 2026-12-08).
- The owner always qualifies (confirmed 2026-12-08). With no other roles and no holders of the
  agent's role, only the owner qualifies. Save draft and Activate both accept it.
- No `'*'` value exists (confirmed 2026-12-08). To open the agent to everyone, the admin picks
  the built-in `user` role. Users who lack `user` stay out (F16).
- "All users except selected" is dropped.

The service creates a custom role named `agent:<username>` with the agent. The access form has
two inputs (confirmed 2026-12-08):

- **Roles**: other `scope: 'Users'` roles, for example `user` or a group synced from LDAP or SAML.
- **Users**: the holders of the agent's own role. This form is the only place that changes them.

Rules for the `agent:<username>` role (confirmed):

1. Only the agent screen changes who holds it. The role endpoints refuse holder changes to it (F15).
2. Nobody can grant it permissions. The permissions table hides it.
3. Its description stays empty, so it never counts as a public role (F14).
4. It carries `hidden: true`, a new `IRole` field. `protected` stays reserved for built-in roles.
   No role list or role picker shows it, Administration › Roles and the user edit form included,
   so no screen offers an edit or delete for it. `roles.delete` refuses it, because nothing
   could recreate a deleted access role. Only Delete agent removes it.
   The agent's access picker offers its own role, never another agent's (confirmed 2026-12-08).

**Rationale**:

- It follows F11: the user carries the role and the agent carries the rule.
- It holds role `_id`s, so it compares straight with `user.roles` without a lookup (F13).
- Role sync from login providers fills it with no new code.
- The mention filter (FR-043) is one query:
  `{ 'agent.accessRoles': { $in: user.roles } }`, plus the owner.
- No list of user ids exists any more, so no document grows with the user count.

**Alternatives considered**:

- **Lists of user ids** (`usage` with `selected` or `all_except`): unbounded, and they put a
  list of other users on a user document, which nothing else does (F11).
- **One role id, `'*' | roleId`**: cannot combine the agent role with an existing group.
  A deleted role makes the agent unusable with no trace.
- **A `'*'` value for "all users"**: dropped (2026-12-08). The `user` role covers it, with the
  F16 limit.
- **The agent as an RBAC scope**: fits management rights (owner, agent admins), not usage.
  `hasPermission` takes one scope, so a mention in a channel cannot weigh both room and agent.
  RBAC cannot deny, so "all users" per agent needs a document per user.

**Follow-ups**:

- When an admin deletes a role, a background job removes its id from every agent. The delete
  does not wait for it (confirmed 2026-12-08).
- Room roles such as `moderator` are out of scope. The picker hides them, and a save rejects them.

## Decision 2 — Where the agent fields live (confirmed: Option A)

The access decision removes both unbounded user lists. The only list left is `draftChannelIds`,
and admins pick those by hand.

### Option A — Embed in the user document (chosen)

```ts
type: 'agent';
agent?: {
  status: 'draft' | 'active' | 'disabled';
  noOwner?: true;
  ownerId: IUser['_id'];
  createdBy: IUser['_id'];
  scope: 'dms' | 'channels' | 'channels_and_dms';
  draftChannelIds: IRoom['_id'][];
  accessRoles: IRole['_id'][];
};
```

Pros:

- The admin list (FR-003 to FR-007) is one query on `Users`, with no copies.
- The mention filter is one query on `Users`.
- One write creates the agent. No orphan can exist.
- It follows the Omnichannel and app-user precedent (F4).
- `agent.status` and `active` change in the same `updateOne`.

Cons:

- `IUser` grows another type-specific subdocument. `IUser.ts:260` has a `TODO` to move such fields out.
- Edits broadcast a small diff to the agent's own sessions (F6).
- Agent indexes live on `Users`. They are sparse.

### Option B — An `agents` collection

`_id` equals the agent user's `_id`, with copies of `username` and `name`.

Pros: agent data stays out of `IUser` and out of the core model.

Cons:

- Create writes two documents, with orphan risk.
- `name` needs a sync path.
- The mention filter needs two queries (F9).
- `status` and `active` can drift.

Option B's main benefit was to keep unbounded lists off the user. Decision 1 removed those
lists, so Option B now costs more than it saves.

### Option C — Hybrid

Small fields on the user, lists in a side collection. Without user lists, it collapses into A.

## Decision 3 — Description, account state, existing roles (confirmed)

- **Description**: the agent reuses the user's `bio` field (FR-013, F10).
- **Account state**: `user.active` is true exactly when `agent.status` is `'active'`.
  The existing login check then refuses a draft token (FR-033) and a disabled agent (FR-034).
  - FR-060 sets the status to `'disabled'` and `noOwner: true` when the owner leaves.
    Assigning a new owner clears `noOwner` and leaves the agent Disabled. Status restoration is
    out of scope. Only a manual Activate brings it back, and Activate requires an active owner (FR-063a).
  - Check before implementation: the deactivation path also runs room-ownership side effects.
- **Existing roles**: anyone who can edit an agent may add any `scope: 'Users'` role to
  `accessRoles`.

### Drawbacks of picking existing roles

1. **Access changes outside the agent screen.** Administration › Roles and login-provider sync
   change who holds an existing role. The agent's owner sees no event. The audit trail lives in
   role changes, not in agent changes.
2. **Service users and other agents.** A role such as `bot` or `user` may include bots, app users
   and other agents. One agent could then mention another and start a reply loop.
   Decision (confirmed): every role matches only human users. The service refuses
   askers whose `type` is `'agent'`, `'bot'` or `'app'`.
3. **Guests.** Picking `guest`, or a role that guests hold, opens the agent to them.
   Decision (confirmed): a role an admin picks applies to the guests who hold it.
4. **Cost and noise, not data.** A wide role does not expose data: FR-024 and FR-025 limit
   answers to what the asker or the channel can already see. It raises usage cost and the number
   of approval requests.
5. **Owner reach.** An owner who is not a workspace admin could open the agent to a large
   group. In this version only workspace admins reach Administration › Agents, so this waits
   for the owner flow.

## Points to decide

- Deferred: does Activate clear `draftChannelIds` after the agent joins them?
- Deferred: do these admin screens show a user's `hidden` roles?
  - Admin › Users, the user info panel (`AdminUserInfoWithData.tsx:79`). It falls back to the raw
    role id when the role store lacks the role.
  - Admin › Users, the Roles column of the table (`UsersTableRow.tsx:58`).
  - Admin › Moderation, the report info (`UserReportInfo.tsx:96`). It shows raw role ids for every
    role today.

## Contracts — choices to confirm

**Scope**: the endpoints of Administration › Agents. See
[contracts/admin-agents-api.md](contracts/admin-agents-api.md).

| # | Fact | Evidence |
|---|------|----------|
| F17 | A route takes `twoFactorRequired: true` and `license: [...]`. | `apps/meteor/server/api/definition.ts:133`, `apps/meteor/ee/server/api/exchange.ts:38` |
| F18 | An EE feature registers its endpoints in its own folder and extends `Endpoints` from there. | `apps/meteor/ee/server/api/abac/index.ts` |
| F19 | Personal access tokens already use 2FA endpoints and store `lastTokenPart` as 6 characters. | `apps/meteor/server/api/v1/users.ts:1350`, `apps/meteor/imports/personal-access-tokens/server/api/methods/generateToken.ts` |
| F20 | `users.autocomplete` returns users of any `type`. | `apps/meteor/server/api/v1/users.ts:1782` |
| F21 | A license add-on is an external module named `<a>.<b>`. The route's `license` option checks it through `hasModule`. | `packages/core-typings/src/license/LicenseModule.ts:33`, `apps/meteor/ee/server/api/v1/middlewares/license.ts` |

Each row is an agent's choice and stays a gap until a person confirms it. The Status column records each decision.

| # | Choice | Alternative | Status |
|---|--------|-------------|--------|
| C1 | The license add-on `chat.rocket.ai` gates every endpoint (F21). | A new internal module. | Confirmed (2026-12-07) |
| C2 | A new permission, `manage-agents`, for `admin`. Owner rights come from `agent.ownerId`, checked in the service. | One permission per action. | Confirmed (2026-12-07) |
| C3 | `agents.create` needs 2FA, because it issues the first token (FR-028). `agents.update`, `activate`, `disable` and `delete` need none. | 2FA on delete too, since it revokes the token. | Open |
| C4 | Create returns the token and user id once, for drafts as well. | Issue the token at Activate. | Open |
| C5 | Access input is `{ roleIds }`, the other roles. The server adds the agent's own role and stores `accessRoles`. | A placeholder id for the agent role inside `roleIds`. | Confirmed (2026-12-08) |
| C6 | The Access tab manages the agent role's holders: `agentRoleUserIds` on create, `agentRole.add`/`remove` on update, and a paged `agents.agentRole.users`. | No user picker; holders come only from another flow. | Confirmed (2026-12-08) |
| C7 | Lifecycle actions are separate endpoints: `activate`, `disable`, `delete`. Owner assignment goes through `agents.update`. | A `status` field on `agents.update`; a separate `agents.assignOwner`. | Open |
| C8 | Delete sends `confirmUsername`, and the server checks it. | A client-only check. | Open |
| C9 | The server names the token. The body carries no `tokenName`. | The admin names the token. | Open |
| C10 | `total` and `activeCount` ignore the list filters. | Counts that follow the filters. | Open |
| C11 | Sort by status is alphabetical on the stored value. | A fixed order: Active, Draft, Disabled. | Open |
| C12 | Activate rejects a channel scope with no channels. | Activate with no channels. | Rejected (2026-12-07): Activate allows no channels. |
| C13 | `draftChannelIds`, `agentRoleUserIds` and each `agentRole` list cap at 100 items. | Another cap. | Open |
