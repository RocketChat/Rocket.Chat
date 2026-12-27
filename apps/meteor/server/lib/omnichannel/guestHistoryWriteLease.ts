import { ClientSafeError } from '@rocket.chat/core-services';
import { LivechatVisitors } from '@rocket.chat/models';
import { Random } from '@rocket.chat/random';

const LEASE_TTL_MS = 5 * 60 * 1000;
const LEASE_HEARTBEAT_MS = 60 * 1000;
const CLEANUP_POLL_MS = 100;

export async function withGuestHistoryWriteLease<T>(visitorToken: string, operation: () => Promise<T>): Promise<T> {
	const leaseId = Random.id();
	const acquired = await LivechatVisitors.acquireGuestHistoryWriteLeaseByToken(visitorToken, leaseId, new Date(Date.now() + LEASE_TTL_MS));

	if (!acquired) {
		throw new ClientSafeError('invalid-token');
	}

	return withHeartbeat(
		() => LivechatVisitors.renewGuestHistoryWriteLeaseByToken(visitorToken, leaseId, new Date(Date.now() + LEASE_TTL_MS)),
		operation,
		() => LivechatVisitors.releaseGuestHistoryWriteLeaseByToken(visitorToken, leaseId),
	);
}

export async function withGuestHistoryCleanupLease<T>(_id: string, operation: () => Promise<T>): Promise<T> {
	const ownerId = Random.id();
	const acquired = await LivechatVisitors.beginGuestHistoryCleanupById(_id, ownerId, new Date(Date.now() + LEASE_TTL_MS), new Date());

	if (!acquired) {
		throw new ClientSafeError('error-guest-history-cleanup-in-progress');
	}

	let operationCompleted = false;
	return withHeartbeat(
		() => LivechatVisitors.renewGuestHistoryCleanupById(_id, ownerId, new Date(Date.now() + LEASE_TTL_MS)),
		async () => {
			const result = await operation();
			operationCompleted = true;
			return result;
		},
		() =>
			operationCompleted
				? LivechatVisitors.finishGuestHistoryCleanupById(_id, ownerId)
				: LivechatVisitors.releaseGuestHistoryCleanupOwnerById(_id, ownerId),
	);
}

export async function waitForGuestHistoryWritesToFinish(_id: string): Promise<void> {
	while (true) {
		await LivechatVisitors.removeExpiredGuestHistoryWriteLeasesById(_id, new Date());
		if (!(await LivechatVisitors.hasGuestHistoryWriteLeasesById(_id))) {
			return;
		}
		await new Promise<void>((resolve) => setTimeout(resolve, CLEANUP_POLL_MS));
	}
}

async function withHeartbeat<T>(renew: () => Promise<boolean>, operation: () => Promise<T>, release: () => Promise<void>): Promise<T> {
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
		await release();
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
