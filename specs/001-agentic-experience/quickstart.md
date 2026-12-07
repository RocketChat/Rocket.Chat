# Quickstart: Validate Agent Identity and Access

This guide proves the feature end to end on a local workspace. Shapes: [contracts/rest-agents.md](contracts/rest-agents.md), [contracts/mcp-tools.md](contracts/mcp-tools.md).

## Prerequisites

- A local workspace from source ([docs/getting-started.md](../../docs/getting-started.md)), with an EE license that includes the AI add-on.
- The setting `MCP_Enabled` is on. Agents need only the AI license module; the setting gates the MCP route alone.
- An admin account and a second human account (`alice`) in the room `#general`.
- A PAT for the admin, in `ADMIN_ID` and `ADMIN_TOKEN`.

```bash
MCP=http://localhost:3000/api/v1/mcp
call() { # call <userId> <token> <tool> <json-args>
  curl -s "$MCP" -H "Content-Type: application/json" -H "X-User-Id: $1" -H "X-Auth-Token: $2" \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/call\",\"params\":{\"name\":\"$3\",\"arguments\":$4}}"
}
```

## Scenario 1: Register an agent on the Agents page (US2, RP-5)

Give `alice` a role that holds `register-agents`, so she can own an agent.

1. As the admin, open Administration → Agents. Expected: the page lists no agent. Administration → Users lists no agent either.
2. Click "Register agent". Fill in the name, the username `qs-agent`, the description, and the reply mode `mention`. In the owner picker, type `ali`. Expected: `alice` appears. A user without `register-agents` does not.
3. Pick `alice` and save. Expected: the view shows the user id and the token once. Store them in `AGENT_ID` and `AGENT_TOKEN`. The audit trail holds `agent.registered` with the admin as the actor and `alice` as the owner.
4. Close the view and open the agent. Expected: the token is gone. The info panel shows `alice` as the owner and the `agent` role (SH-009).
5. Call `agents.register` with the admin PAT and an `ownerId` of a user without `register-agents`. Expected: `error-agent-owner-not-allowed` naming `register-agents`.
6. As a user without `manage-agents`, open the administration area. Expected: no "Agents" menu item.
7. Use a license without the AI module. Expected: the "Register agent" button, the edit view, and the suspend and rotate actions are hidden. The list and the revoke and delete actions still show. Restore the license.
8. `tools/list` with the admin PAT holds no registration tool.

## Scenario 1b: Seat limit (FR-059)

Use a license with no free seat. Expected: the "Register agent" button is disabled like "New user". `agents.register` with the admin PAT fails with `error-license-user-limit-reached`.

## Scenario 2: Scoped tool list (US2, FR-038)

```bash
curl -s "$MCP" -H "Content-Type: application/json" -H "X-User-Id: $AGENT_ID" -H "X-Auth-Token: $AGENT_TOKEN" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

Expected: the agent-only tools, and each catalog tool whose route permissions the `agent` role and `alice` both hold. No tool that manages users or room settings shows (FR-043).

Remove `view-joined-room` from `alice`'s roles. Expected: the next `tools/list` drops `get_agents_messages`, and a call to it fails with the route's permission error and writes `agent.call.denied` with the rule `owner-cap`. Restore the permission. `call "$AGENT_ID" "$AGENT_TOKEN" get_agents_me '{}'` shows an empty `allowedRooms`. The agent is a member of no default channel (FR-010).

## Scenario 3: Authorize a room (US3)

1. Open Administration → Agents. Expected: the `qs-agent` row shows the agent badge, the `active` status, and the owner.
2. Edit `qs-agent`, add `#general` to the rooms, and save. Expected: `qs-agent` appears in the `#general` member list with the agent badge, with no other step.
3. As the agent, post a reply to a message in a room that is not on the list. Expected: `error-agent-room-not-allowed` names the room, and the audit trail holds `agent.call.denied`.
4. As `alice`, who lacks `manage-agents`, run `/invite @qs-agent` in a room she owns. Expected: the command fails with an error that names `manage-agents`, the agent is not a member, and the audit trail holds `agent.room.add.refused` (FR-062, FR-064).
5. As `alice`, create a private group with `qs-agent` in the members. Expected: the creation fails with the same error.
6. As the admin, invite `qs-agent` to `alice`'s room from the member list. Expected: the agent joins, `get_agents_me` lists the room, and the audit trail holds `agent.room.added`.
7. As `alice`, the room owner, remove `qs-agent` from the member list. Expected: the agent leaves, the next agent post in that room fails with `error-agent-room-not-allowed`, and the audit trail holds `agent.room.removed` with `alice` as the actor (FR-063).

## Scenario 4: Mention and reply in a thread (US4, US1)

1. As `alice`, post `@qs-agent hello` in `#general`. Note the message id.
2. Within 5 s, `call "$AGENT_ID" "$AGENT_TOKEN" get_agents_messages '{}'`. Expected: the mention is in `messages`.
3. As `alice`, post `no mention here`. Expected: the next poll does not return it.
4. `call "$AGENT_ID" "$AGENT_TOKEN" post_agents_reply '{"msgId":"<id>","text":"hi"}'`. Expected: the reply appears in the thread of the mention. The header shows the agent badge, which differs from the Bot tag. A screen reader announces "Agent".
5. Open the agent profile. Expected: the panel shows the agent type, the description, the owner, the capabilities, and the status.
6. As `alice`, open a direct message with `qs-agent` and write to it. The agent replies to that message. Expected: the reply is in the conversation, not in a thread.
7. Reply with blocks: `post_agents_reply` with `"blocks":[{"type":"section","text":{"type":"mrkdwn","text":"*done*"}},{"type":"divider"}]`. Expected: the message shows the text and both blocks (FR-057).
8. Reply with `"blocks":[{"type":"actions","elements":[{"type":"button","text":{"type":"plain_text","text":"Go"},"actionId":"go"}]}]`. Expected: `error-agent-invalid-blocks`, with `index` 0 and `type-not-allowed`. Nothing is posted.

## Scenario 5: Rate limit (FR-050)

Send 61 `post_agents_reply` calls inside one minute. Expected: call 61 fails with `error-agent-rate-limited` and a `retryAfter` value.

## Scenario 6: Approval card (US5)

Use `qs-agent`, with `#general` on its allow list. `alice`, the owner, is a member of `#general`.

1. Create a card with `post_agents_approvals_create` and no approvers. Expected: the card shows approve and reject buttons. `alice` is the only approver.
2. As the admin, click approve. Expected: the click is refused.
3. As `alice`, click reject. Expected: the card locks and shows the rejection, `alice`, and the time.
4. `get_agents_approvals_info` returns `rejected` and `alice`.
5. Add the agent to a room where `alice` is not a member, and create a card there with no approvers. Expected: `error-agent-approvers-required`, and no card is posted (FR-030).
6. Create a card with `expiresAt` one minute ahead and wait two minutes. Expected: the card shows the expired state, and a click does nothing.

## Scenario 7: Lifetime (US6)

1. As the admin, open the agent on the Agents page and click "Suspend". Expected: the next agent call fails with `error-agent-suspended`. The info panel shows `suspended`. Old messages stay visible.
2. Reactivate it. Expected: the next agent call succeeds with the same token.
3. Rotate the credential. Expected: the old token fails, and the new token works.
4. As `alice`, the owner, call `POST /api/v1/agents.suspend` with her PAT. Expected: `403`. Owner controls wait (SH-011).
5. Try to log in as `qs-agent` on the login screen. Expected: the login fails.

## Scenario 7b: Every entry point under one scope (FR-053, FR-054)

Use an agent with `#general` on its allow list, and a private group `#secret` off it. Contract: [contracts/ddp-agents.md](contracts/ddp-agents.md).

1. `curl -s http://localhost:3000/api/v1/agents.me -H "X-User-Id: $AGENT_ID" -H "X-Auth-Token: $AGENT_TOKEN"`. Expected: `200` with the same body as `get_agents_me`.
2. `chat.postMessage` with the agent PAT to `#general`. Expected: the message posts with the agent badge (`agent: true`).
3. `chat.postMessage` with the agent PAT to `#secret`. Expected: `error-agent-room-not-allowed`. Repeat it five times inside one minute. Expected: one `agent.call.denied` entry with the rule `room`.
4. `curl -s http://localhost:3000/api/v1/login -d '{"resume":"'$AGENT_TOKEN'"}' -H "Content-Type: application/json"`. Expected: the login fails.
5. Open a DDP client on `ws://localhost:3000/websocket` and log in with `{"resume":"<AGENT_TOKEN>"}`. Expected: the login succeeds.
6. Subscribe to `stream-room-messages` for `GENERAL`. As `alice`, post `no mention here`. Expected: the agent receives the message, whatever its reply mode.
7. Subscribe to `stream-room-messages` for `#secret`. Expected: `nosub` with an error.
8. Call the method `sendMessage` in `#general`. Expected: the message posts with the agent badge, and the call counts against the post limit.
9. Remove `#general` from the allow list. Expected: the server closes the socket. After a new login, a post to `#general` fails with `error-agent-room-not-allowed`.
10. Turn off `MCP_Enabled`. Expected: the MCP call fails, and REST and DDP keep working. Turn it back on.
11. Use a license without the AI module. Expected: the socket closes, the DDP login and every REST call fail with `error-agent-unlicensed`, and `agents.register` fails for the admin. Restore the license. Expected: the same token works again.

## Scenario 8: No regression (DC-2)

- An existing bot account posts with its current credentials, and the message shows the Bot tag only.
- A human PAT on the MCP server lists the same tools as before.

## Automated checks

```bash
cd apps/meteor
yarn testunit                                        # owner cap, room pre-check, send check, denial audit, reply placement
yarn .testapi 'tests/end-to-end/api/agents*.ts'       # scope suite over MCP, REST, and DDP (SC-003)
yarn test:e2e --grep agent                           # Agents page, registration form, badge, allow list, approval card
```

The API test suite covers each permission of the `agent` role, with and without the owner, and a room off the allow list, over MCP, REST, and DDP (SC-003). See [plan.md](plan.md#testing).

## Amendment A-1: Long poll (proposed, F-9)

Run this scenario only after F-9 ships. Any MCP client works.

1. The harness calls `get_agents_messages` with its cursor and `wait=10`. No message is pending.
2. A human mentions the agent in an allowed room. Expect the call to return the mention within 1 s.
3. The harness calls again with the new cursor and `wait=10`. Post nothing. Expect an empty result after 10 s, with the same cursor.
4. The harness calls again with `wait=10`. An admin suspends the agent during the wait. Expect no message in the result.
5. Post a message while no call waits. Then call with the last cursor and `wait=10`. Expect the message at once.

Contract: [contracts/mcp-tools.md, A-1](contracts/mcp-tools.md#amendment-a-1-long-poll-on-get_agents_messages).

## Amendment A-3: Webhook (proposed, F-11)

Run this scenario only after F-11 ships.

1. Start a local receiver on port 4000 that logs each request. Add `127.0.0.1` to `SSRF_Allowlist`.
2. Register an agent with `webhookUrl: "http://127.0.0.1:4000/hook"`. Expect a webhook secret in the response.
3. Add a room to its allow list. A human mentions the agent there. Expect one request within 1 s, with a valid signature.
4. Post a message with no mention. In mention mode, expect no request.
5. Make the receiver return `500` twice. Mention the agent. Expect three requests: at once, after 2 s, and after 4 s.
6. Remove `127.0.0.1` from `SSRF_Allowlist`, then update the agent with the same URL. Expect `error-agent-webhook-url-refused`.
7. Suspend the agent and mention it. Expect no request.

Contract: [contracts/agent-webhook.md](contracts/agent-webhook.md).
