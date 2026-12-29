import { ClientSafeError } from '@rocket.chat/core-services';
import { LivechatVisitors } from '@rocket.chat/models';
import { Random } from '@rocket.chat/random';

import { hasWorkerExited, localWorker } from './guestHistoryWorker';

const LEASE_TTL_MS = 5 * 60 * 1000;
const LEASE_HEARTBEAT_MS = 60 * 1000;
const CLEANUP_POLL_MS = 100;

export async function withGuestHistoryWriteLease<T>(visitorToken: string, operation: () => Promise<T>): Promise<T> {
	const leaseId = Random.id();
	const acquired = await LivechatVisitors.acquireGuestHistoryWriteLeaseByToken(visitorToken, {
		id: leaseId,
		expiresAt: new Date(Date.now() + LEASE_TTL_MS),
		worker: localWorker,
	});

	if (!acquired) {
		throw new ClientSafeError('invalid-token');
	}

	return withHeartbeat(
		() => LivechatVisitors.renewGuestHistoryWriteLeaseByToken(visitorToken, leaseId, new Date(Date.now() + LEASE_TTL_MS)),
		operation,
		() => LivechatVisitors.releaseGuestHistoryWriteLeaseByToken(visitorToken, leaseId),
	);
}

export async function withGuestHistoryCleanupLease(_id: string, operation: () => Promise<void>): Promise<void> {
	const ownerId = Random.id();
	const now = new Date();
	const owner = { id: ownerId, expiresAt: new Date(now.getTime() + LEASE_TTL_MS), worker: localWorker };
	if (!(await LivechatVisitors.beginGuestHistoryCleanupById(_id, owner, now))) {
		const visitor = await LivechatVisitors.findOneById(_id, { projection: { disabled: 1, __guestHistoryCleanup: 1 } });
		// A contact deletion may retry channels that a previous attempt already removed.
		if (visitor?.disabled) {
			return;
		}
		const previous = visitor?.__guestHistoryCleanup?.owner;
		if (
			!previous?.sweeping ||
			previous.expiresAt > now ||
			!hasWorkerExited(previous.worker) ||
			!(await LivechatVisitors.beginGuestHistoryCleanupById(_id, owner, now, previous.id))
		) {
			throw new ClientSafeError('error-guest-history-cleanup-in-progress');
		}
	}

	return withHeartbeat(
		() => LivechatVisitors.renewGuestHistoryCleanupById(_id, ownerId, new Date(Date.now() + LEASE_TTL_MS)),
		async () => {
			await waitForGuestHistoryWritesToFinish(_id, ownerId);
			if (!(await LivechatVisitors.startGuestHistorySweepById(_id, ownerId))) {
				throw new Error('Guest history lease was lost');
			}
			await operation();
		},
		async (succeeded) => {
			let disabled = false;
			try {
				if (succeeded) {
					// Disabling clears the lease, so finish any pending renewal first.
					const { matchedCount } = await LivechatVisitors.disableById(_id, ownerId);
					if (!matchedCount) {
						throw new Error('Guest history lease was lost');
					}
					disabled = true;
				}
			} finally {
				if (!disabled) {
					await LivechatVisitors.releaseGuestHistoryCleanupOwnerById(_id, ownerId);
				}
			}
		},
	);
}

async function waitForGuestHistoryWritesToFinish(_id: string, ownerId: string): Promise<void> {
	while (true) {
		const visitor = await LivechatVisitors.findOneById(_id, { projection: { __guestHistoryCleanup: 1 } });
		const writers = visitor?.__guestHistoryCleanup?.leases;
		if (!writers?.length) {
			return;
		}
		const now = new Date();
		const expired = writers.filter(({ expiresAt }) => expiresAt <= now);
		if (expired.length) {
			if (!expired.every(({ worker }) => hasWorkerExited(worker))) {
				throw new ClientSafeError('error-guest-history-cleanup-in-progress');
			}
			if (
				!(await LivechatVisitors.releaseAbandonedGuestHistoryWritersById(
					_id,
					ownerId,
					expired.map(({ id }) => id),
					now,
				))
			) {
				throw new Error('Guest history lease was lost');
			}
			continue;
		}
		await new Promise<void>((resolve) => setTimeout(resolve, CLEANUP_POLL_MS));
	}
}

async function withHeartbeat<T>(
	renew: () => Promise<boolean>,
	operation: () => Promise<T>,
	release: (succeeded: boolean) => Promise<void>,
): Promise<T> {
	let renewalError: unknown;
	let renewalFailed = false;
	let renewal: Promise<void> = Promise.resolve();
	const heartbeat = setInterval(() => {
		renewal = renewal.then(async () => {
			try {
				if (!(await renew())) {
					throw new Error('Guest history lease was lost');
				}
				renewalError = undefined;
				renewalFailed = false;
			} catch (error) {
				renewalError = error;
				renewalFailed = true;
			}
		});
	}, LEASE_HEARTBEAT_MS);
	heartbeat.unref?.();

	let result: T | undefined;
	let operationError: unknown;
	let operationFailed = false;
	try {
		result = await operation();
	} catch (error) {
		operationError = error;
		operationFailed = true;
	}

	clearInterval(heartbeat);
	await renewal;

	let releaseError: unknown;
	let releaseFailed = false;
	try {
		await release(!operationFailed && !renewalFailed);
	} catch (error) {
		releaseError = error;
		releaseFailed = true;
	}

	const errors = [
		...(operationFailed ? [operationError] : []),
		...(renewalFailed ? [renewalError] : []),
		...(releaseFailed ? [releaseError] : []),
	];
	if (errors.length === 1) {
		throw errors[0];
	}
	if (errors.length > 1) {
		throw new AggregateError(errors, 'Guest history operation and lease cleanup failed');
	}

	return result as T;
}
