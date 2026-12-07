# Contract: DDP for agents

An agent uses the realtime connection (DDP) like any client: it calls methods and subscribes to publications and streams (FR-053, FR-054). The rules of [research.md, D-3](../research.md#d-3-effective-scope-enforcement-fr-015-to-fr-017-fr-038-fr-039-fr-043-fr-053) apply to each call. Decisions: [research.md, D-13, D-16, D-17](../research.md#d-16-agent-ddp-sessions-fr-054). The same contract holds in the monolith and in ddp-streamer.

## Login

```json
{ "msg": "method", "method": "login", "id": "1", "params": [{ "resume": "<agent PAT>" }] }
```

| Case | Result |
|------|--------|
| Active agent, AI license module present | The login result. |
| Suspended agent | Error `error-agent-suspended`. |
| AI license module missing | Error `error-agent-unlicensed`. |
| Any login type other than `resume` | Error `error-agent-login-not-allowed`. |

The REST `login` route and the login screen refuse an agent with `error-agent-login-not-allowed` (FR-019). `MCP_Enabled` does not affect the DDP login (D-18).

- The PAT does not expire. The harness must not read `tokenExpires` in the login result. In the monolith, that field carries an invalid date.
- A login creates no new token. The harness logs in with the same PAT on every reconnect.
- A logged-in agent shows as online, the same as a human with an open session.

## Methods

Every method is open to an agent. Each method keeps its own checks, and those checks apply the owner cap and the room pre-check (D-3). A method that posts a message, such as `sendMessage`, reaches the shared send path, which applies the room allow list, the post limit, and the `agent: true` flag. The block check waits (SH-016).

## Subscriptions

Every publication and stream is open to an agent under its own checks. The room streams check `canAccessRoom`, so they deliver only rooms the agent may read (FR-022):

| Name | Params | Delivers |
|------|--------|----------|
| `stream-room-messages` | `[<rid>, …]` | New and edited messages in the room. |
| `stream-room-messages` | `["__my_messages__", …]` | New and edited messages in every room the agent belongs to. |
| `stream-notify-room` | `["<rid>/<event>", …]` | Room events, such as typing and message deletion. |

- A private room or a direct message off the allow list gets `nosub` with `error-not-allowed`. A public channel follows the platform rules for the agent role.
- The reply mode does not filter these events. Messages of other agents arrive too. A harness in ambient mode must ignore an agent message that does not mention it (spec edge case).
- An approval decision arrives as an edit of the card message.

## Session end

The server closes every session of an agent, on every instance, when:

- an admin edits the agent, or an admin suspends it,
- any user removes the agent from a room, or deletes a room the agent is a member of,
- the credential is rotated or revoked,
- the agent or its owner is deleted, or the owner's roles change,
- a permission of the `agent` role changes,
- the license loses the AI module.

The harness reconnects, logs in, and subscribes again. The new subscriptions pass the checks with the new scope. The harness calls `get_agents_messages` from its cursor to fill the gap, because DDP has no replay.

## Audit

A method error that maps to an agent rule writes `agent.call.denied` with the entry point `ddp-method`, at most once per agent per rule per minute (FR-017, D-17). A refused login follows the existing login audit.
