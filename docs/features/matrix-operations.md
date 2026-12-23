# Matrix delivery and device operations

## Evaluate encrypted federation

Use a fresh test database, a federation license and a secure browser context. Do not point this build at a production workspace. Run `yarn install --immutable` and `yarn build` at the repository root, then `yarn dev` in `apps/meteor` as described in [Getting started](../getting-started.md). Yarn applies the evaluation SDK patch automatically. No separate homeserver checkout is required.

1. Configure Matrix federation between the test servers, including their domains, TLS and discovery. Enable **Enable native Federation** and **Allow joining encrypted federated rooms** on each Rocket.Chat workspace.
2. In Rocket.Chat Web, create a private channel, select **Federated** and **Encrypted**, and invite users from another workspace and Element.
3. Accept the invitations. Send a different message from each client. Confirm that each message appears once and is readable on all three clients.
4. Sign in to the first account using a separate browser profile. Open **Account → Security → Matrix devices** and verify the new browser from the original one. Keep the original browser available until verification finishes.

A Rocket.Chat encryption password cannot restore Matrix history. Set up Matrix recovery separately and store the recovery key outside the browser.

## Collect

Enable **Logs → Prometheus** only on a private monitoring network. Restrict access to `/metrics` on the configured exporter port (default 9458). Scrape each Rocket.Chat worker every 15–30 seconds. Leave the metrics reset interval at zero. Monitor scrape failures separately. Scope all rules below to one workspace with federation expected to be on. These are starting thresholds, not agreed service objectives.

The `rocketchat_matrix_` series have no labels. Collect only these series for this dashboard. Do not copy the full exporter response, application logs, network traces, database rows, identifiers, message content, login material, device keys or recovery data into alerts or tickets. Record only the time range, deployed version, numeric trends, actions and outcome.

Enabling Prometheus also opts active Web sessions in to two best-effort failure flags on their next Matrix account check. Disabling it stops intake immediately. A browser can combine both flags into one authenticated report per minute. Reports do not include counts, identifiers or errors. Offline clients, closed tabs and rejected submissions can leave gaps. These are reports, not a count of messages or people, and cannot establish whether anyone can read a particular message.

## Alert and respond

- **Unknown state:** alert on `rocketchat_matrix_delivery_up != 1` for two minutes or a missing series. Zero means the queue read failed. Non-numeric readings mean unavailable, including disabled federation. Do not interpret them as empty queues. Check expected settings and license, worker startup, MongoDB primary availability and read latency. Look for an incomplete upgrade. Escalate persistent unknown state rather than editing queue records.
- **Delivery pressure:** warn on `min(rocketchat_matrix_delivery_healthy) == 0` for two minutes. Health becomes zero at 1,000 pending slots, 300 seconds of oldest head age, five retries on any current head, or one blocked destination. Page if age reaches 900 seconds, or if `rocketchat_matrix_delivery_largest_queue` reaches 80% of the configured per-destination limit (`FEDERATION_MAX_PENDING_PER_DESTINATION`, default 100,000). Check peer availability, connectivity, time synchronization, worker compatibility, signing configuration and feature settings. Restore connectivity or the approved service configuration; let normal retries drain work. Do not raise capacity without checking free space and incoming load.
- **Blocked delivery:** `rocketchat_matrix_delivery_blocked` counts destinations waiting for the original interactive retry or cancellation confirmation. Its `rocketchat_matrix_delivery_reconciling` subset includes cancelled transactions even during a live retry. Allow the original client retry window (ten minutes). After expiry, or after a possibly transmitted key is revoked, the worker sends an empty transaction under the original ID. Only a peer HTTP 200 releases the next transaction. This does not confirm delivery of the cancelled share. If the peer cannot confirm, keep ordering intact and escalate interoperability or availability. Never replay a revoked share, synthesize a receipt, skip a slot or restore older state to bypass the block.
- **Retirement:** investigate `sum(increase(rocketchat_matrix_retirement_failures_total[5m])) > 0`. Page if `time() - max(rocketchat_matrix_retirement_last_success_timestamp_seconds) > 180` for two minutes. A zero timestamp means no successful full sweep on that worker. Check the minute scheduler, login observer and database access; allow a complete reconciliation to finish. This measures freshness of the last clean full sweep, not the exact delay from logout. A targeted update cannot clear a missed full sweep.
- **Web recovery:** investigate three or more reports over ten minutes for either `sum(increase(rocketchat_matrix_backup_stalled_reports_total[10m]))` or `sum(increase(rocketchat_matrix_decrypt_failed_reports_total[10m]))`. A stalled backup reached the one-minute retry delay. A decrypt report means a pending event still failed a post-sync decryption attempt; keys can arrive later. Check delivery first, then storage availability and recent client or identity changes. Ask affected users to keep an existing trusted session open, check backup status, and use the in-app verification and recovery flows locally. Never request recovery material, clear browser storage or reset identities as a diagnostic step.

## Identify and retry a destination

Use the authenticated Rocket.Chat REST API over TLS on a current worker. Both requests require a federation license, enabled federation and `edit-privileged-setting` (admin by default). No Prometheus opt-in is required. Never add peer names to metric labels. Keep the privileged response and any request URLs containing peer names out of public dashboards, shared logs and tickets.

1. Alert on `max(rocketchat_matrix_delivery_refused) > 0`. These destinations are also counted in `delivery_reconciling` and `delivery_blocked`. Inspect `GET /api/v1/federation.delivery?limit=25`. Only pending destinations on this origin appear. For `more: true`, pass the last destination as URL-encoded `after` on the next page. The limit is 1–100. Alternatively, use `?destination=peer.example` for one exact match. Pages are fresh snapshots; repeat after changes.
2. Check `pending`, `oldestAge` (seconds), `attempts`, `inFlight`, `retryAfter` (seconds until lease, client window or backoff expiry) and `blocked`. An unblocked busy peer generally needs no intervention. For `requires-client-retry`, allow the original client to retry. For `authorization-revoked`, let the worker reconcile the cancelled head. For `cancellation-refused`, check the numeric `refusalStatus` and resolve the peer configuration or availability issue. Zero delay on a refusal does not imply automatic retry.
3. For an eligible backoff or refusal, send `POST /api/v1/federation.delivery.retry` with JSON `{\"destination\":\"peer.example\",\"sequence\":21}`, substituting the exact observed destination and `sequence`. Never supply a transaction ID or payload. `scheduled: true` means only that the worker can try this head. If false, re-read; the head may have changed, be leased, already scheduled or require the original client. Do not loop. Read and retry requests are limited separately (30 and 5 per minute).
4. **Only after confirming peer support**, if that peer refuses an empty cancellation, include `\"barrier\":true` in the same request for the refused head. This authorizes the Rocket.Chat-specific `chat.rocket.transaction_barrier` EDU with empty content, not a standardized Matrix cancellation. The worker keeps the original transaction ID. `barrier: true` on the status means this choice persists for the head, including after restart. Never use it to deliver a key or bypass a peer rejection. If the peer still refuses, stop and escalate.
5. Check the same peer again. A new head or an empty result and decreasing aggregate pressure show progress. A rejected or unavailable status request is not an empty result. In an isolated drill, repeat the old request after the head advances; it must not schedule the next slot. Confirm an ordinary account cannot inspect or retry the queue. Do not induce a peer outage in production.

## Upgrade, rollback and restore

A replica-set primary election, process restart or compatible rolling replacement does not require reapproval. The guard checks delivery format 1 and the database and collection identities, not the software version or primary address. It runs before SDK delivery, local recovery and federation configuration. A startup failure leaves federation fenced; a responding native chat service does not indicate delivery readiness.

- **First upgrade from unmarked storage:** stop all writers, including old workers, and take a verified current backup. For a populated installation, calculate a Matrix witness on that authoritative source and provide it as `FEDERATION_LEGACY_WITNESS` on one candidate worker. Remove the variable after successful enrollment. Do not use legacy enrollment for restore. A fresh, empty Matrix store enrolls automatically. Once enrolled, add compatible workers normally.
- **Controlled rollback:** pause new encrypted sends and drain work the old build cannot read, including refused cancellations and barrier retries. Confirm it supports the active backup generation. Keep the same database. Older workers that predate the guard cannot enforce it; never start them on a recovery target. If the delivery format or queue state is incompatible, keep all writers stopped and return to the compatible binary or use an approved migration. Never delete or edit the format record.
- **Logical restore:** isolate all source and target workers and other writers. Preserve the authoritative source. Take a consistent backup and an independent, current off-target checkpoint. Restore into a new empty database, retaining the indexes. Compare the full source and target before application startup, including users and login retirement, rooms, subscriptions, settings, history, federation events, queues, devices, sync cursors and backups. Verify the source stayed unchanged. If a current source or trusted checkpoint is unavailable, do not resume; an older backup cannot reconstruct later revocations.
- **Approve the matched target:** use `FEDERATION_RESTORE_TARGET` equal to the exact target database name and `FEDERATION_RESTORE_WITNESS` equal to the current source Matrix witness. Do not set the legacy variable. Start one guarded worker. Only after a successful validation and controlled exchange, remove both restore variables, restart, verify again, then admit the other workers. Keep the old source fenced. A mismatch, missing format record, missing collection or unknown format requires investigation and a fresh restore, not a newly generated target witness.

To calculate a witness, stop all writers and run this in `mongosh` on the authoritative source database. Capture the result privately, never in logs.

```js
(() => {
	const hash = require('crypto').createHash('sha256');
	for (const name of db.getCollectionNames().filter((entry) => entry.startsWith('matrix_')).sort()) {
		const collection = db.collection(name);
		const indexes = collection.getIndexes().sort((a, b) => a.name.localeCompare(b.name, 'en'));
		hash.update(JSON.stringify([name, indexes.map(({ name, key, unique, sparse, expireAfterSeconds, partialFilterExpression }) =>
			({ name, key, unique, sparse, expireAfterSeconds, partialFilterExpression }))]));
		collection.find().sort({ _id: 1 }).forEach((doc) => hash.update(EJSON.stringify(doc, { relaxed: true }) + '\n'));
	}
	return hash.digest('hex');
})()
```

The witness hashes `matrix_` collections and index definitions; it supplements rather than replaces the full stopped-source comparison. The runtime binding detects ordinary logical restores, not an in-place data rewrite, physical rollback or UUID-preserving restore. Prohibit those operations on a serving database. Recover through the isolated logical-restore procedure instead. Keep replica elections and compatible upgrades separate from restores.

## Confirm recovery

Use the maximum across workers for each shared queue gauge, not a sum. `delivery_pending` counts all federation slots for this origin, including non-encrypted work, not bytes or unique messages. `delivery_oldest_seconds` and `delivery_max_retries` describe current queue heads, not lifetime totals. Worker clocks must agree. Check that the exporter is up, blocked slots clear, backlog and age fall, retries subside, full sweeps resume and new reports stop rising. Validate a controlled encrypted exchange with test accounts without retaining its content. No alert indicates successful decryption by itself.
