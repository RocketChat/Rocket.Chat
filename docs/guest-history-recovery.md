# Recover an interrupted guest history removal

Retry removal first. On Linux, a retry can reclaim an expired writer or sweep owner when the kernel reports that its process no longer exists in the same boot and PID namespace. A paused process still owns its work. A different host, a restarted container, a reused PID or a missing worker identity can prevent automatic recovery.

## Recover a lease that cannot be verified locally

This procedure requires a maintenance window and database administrator access.

1. Identify the affected visitor by its exact `_id`. Inspect only `disabled` and `__guestHistoryCleanup` in `rocketchat_livechat_visitor`. Skip visitors already disabled.
2. Stop traffic and automatic restarts. Shut down all Rocket.Chat processes and background workers that can write to this database. Verify with the process supervisor on **every** node that the old processes have terminated and that outstanding database and upload operations have finished. If any node is unreachable or merely suspended, stop here.
3. Read the visitor again. For an active cleanup, record the exact expired lease IDs and expiration times. Preserve `__guestHistoryCleanup.active` so writes remain blocked. Never clear the entire cleanup object.
4. In one update scoped to this visitor, require `disabled != true`, `__guestHistoryCleanup.active == true` and the exact cleanup state read in step 3. Remove only the confirmed expired entries from `__guestHistoryCleanup.leases` and unset `__guestHistoryCleanup.owner` only if that owner was also confirmed stopped and expired. If the state changed, stop and recheck ownership.
5. Restart the service and retry the original guest or contact removal. Verify that the visitor is disabled and the cleanup state has been cleared by normal completion before restoring traffic.
