# Livechat availability notifications for apps

## When to recheck availability

A department can become available without a new room or message. Apps with `livechat-status.read` can implement `IPostLivechatAvailabilityChanged` to recheck pending work after an agent status change. The callback `executePostLivechatAvailabilityChanged(context, read, http, persistence, modify)` receives a hint, not a routing decision.

| `context.reason` | Trigger | Scope |
| --- | --- | --- |
| `agent-status` | An individual Livechat status write changes a record, including restoration at login. | `departmentIds` lists distinct memberships. If the lookup fails, returns no memberships, or yields invalid IDs, the field is omitted. |
| `business-hours` | An opening or closing operation changes agent statuses in bulk. | `departmentIds` is omitted. A bulk write does not emit a separate event for each agent. |

When `departmentIds` is absent, recheck all departments relevant to the app. For each affected department, call `isOnlineAsync(departmentId)` before acting. For example, an agent can go offline while another agent still serves that department. The reason identifies the write, not the cause of an offline result.

## Delivery limits

An unchanged write does not trigger a notification. A schedule boundary alone does not guarantee one. Delivery is best effort; a listener failure does not roll back an agent status change. Apps should tolerate repeated hints and reconcile missed changes independently. The event does not replace presence notifications or cover every configuration change.
