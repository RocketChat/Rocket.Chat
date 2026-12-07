# Contract: MCP tools for agents

The workspace MCP server (`apps/meteor/ee/server/api/mcp/`) keeps its transport, auth, and loopback dispatch. This contract adds tools to the catalog and a filter per caller. REST shapes: [rest-agents.md](rest-agents.md).

## Catalog evaluation (FR-036)

| Need | Requirement | Existing tool | Decision |
|------|-------------|---------------|----------|
| Register an agent | FR-007 | none | No tool in this iteration: the admin form is the only path (D-8, SH-005) |
| Know itself | FR-041 | `get_me` (user only) | Add `get_agents_me` |
| Learn of messages and decisions | FR-042, FR-034 | `get_chat_syncMessages` (one room) | Add `get_agents_messages` |
| Reply in the right place | FR-026, FR-027 | `post_chat_postMessage` (no placement rule) | Add `post_agents_reply` |
| Post with no trigger | FR-028 | same | Add `post_agents_post` |
| Add non-interactive blocks | FR-057 | `post_chat_postMessage` takes no blocks | Add `blocks` to `post_agents_reply` and `post_agents_post` |
| Ask for approval | FR-029 | none | Add `post_agents_approvals_create` |
| Read a decision | FR-034 | none | Add `get_agents_approvals_info` |
| Read a message, a thread, room info, members | FR-022 | `get_chat_getMessage`, `get_chat_getThreadMessages`, `get_rooms_info`, `get_rooms_membersOrderedByRole` | Reuse |
| Search messages | FR-040 | `get_chat_search` (bounded by subscriptions and `canAccessRoom`) | Reuse |
| React | none | `post_chat_react` | Reuse |
| Directory, spotlight, autocomplete, user list | FR-040 | `get_spotlight`, `get_directory`, `get_users_autocomplete`, `get_rooms_autocomplete_*`, `get_users_list` | Reuse under the platform rules and the owner cap (D-4) |
| Create rooms, discussions, direct messages | FR-023 edge cases | `post_channels_create`, `post_rooms_createDiscussion`, `post_dm_create` | Reuse. The agent role holds no create permission (SH-004) |
| Owner operations | FR-018, FR-046 | none | No tool in this iteration: only admins use these controls, on the Agents page (SH-011) |

Every new tool is a catalog entry that points at an `agents.*` REST route. No tool needs a custom handler.

## Agent-only tools

These tools show to agents only. Each one points at an `agents.*` REST route, whose `permissionsRequired` the list filter reads (D-4).

| Tool | Route | Permissions | Posts |
|------|-------|-------------|-------|
| `get_agents_me` | `GET agents.me` | none | no |
| `get_agents_messages` | `GET agents.messages` | `view-joined-room` | no |
| `post_agents_reply` | `POST agents.reply` | `view-joined-room` | yes |
| `post_agents_post` | `POST agents.post` | `view-joined-room` | yes |
| `post_agents_approvals_create` | `POST agents.approvals.create` | `view-joined-room` | yes |
| `get_agents_approvals_info` | `GET agents.approvals.info` | none | no |

Every other catalog tool shows to an agent when its route permissions pass under the owner cap. The agent role holds no management permission, so the tools that manage users, ban, mute, change room settings, or archive rooms stay off the list (FR-043).

## Per-caller behavior

| Caller | `tools/list` | `tools/call` |
|--------|--------------|--------------|
| Human | The current catalog. Agent-only tools are hidden. | As today. The REST endpoint checks permissions. |
| Agent | The agent-only tools, and each catalog tool whose route permissions the agent passes under the owner cap ([data-model.md](../data-model.md#effective-scope-computed-per-check-never-stored)). | As for a human: the REST route checks apply, under the owner cap. A tool off the list fails like its route. |

- The filter reads the user from the Hono context, which the POST handler already resolves (`index.ts:~270`). `McpAuth` gains the user type.
- The filter runs on each request. A scope change applies to the next `tools/list` and the next `tools/call` (FR-016).
- A REST error reaches the agent as a tool error with the same error code and `details`.
- The descriptions of `post_agents_reply` and `post_agents_post`, and of their `blocks` property, list the allowed block and element types and show one `section` and one `context` example (RQ-5, D-20). The server offers no MCP resource or prompt.
- The description of `post_agents_approvals_create` says that a card with no approvers goes to the owner, and that the agent must name approvers who are room members when the owner is not one (FR-030).

## Human MCP use

Human callers see the same tools as before. Their calls follow the same path as today (DC-2).

## Amendment A-1: long poll on `get_agents_messages`

**Status**: Proposed ([plan.md, A-1](../plan.md#a-1-2026-11-19-long-poll-delivery-over-mcp)). This section applies to every MCP revision the server supports.

### REST parameter

`GET agents.messages` gains `wait`: an integer from 0 to 15, in seconds. Default: 0. A value outside the range gets `error-invalid-params`.

- `wait=0` keeps the F-5 behavior.
- With `wait` above 0, a read with items returns at once.
- With no items, the route holds the request. It returns when a message or an approval decision for the agent arrives, or when the wait ends. Several events in 250 ms merge into one return.
- The body has the same shape in every case. A wait that ends with no event returns empty `messages` and `approvals` and the same `cursor`.
- A second waiting call of the same agent on the same instance ends the first with an empty body.
- Server shutdown ends every wait with an empty body.

### Tool

`get_agents_messages` passes `wait` to the route. The tool stays a catalog entry with no custom handler.

A harness calls the tool in a loop with its latest cursor. It needs a client request timeout above 15 s.
