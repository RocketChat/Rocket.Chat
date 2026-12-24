import { setTimeout, clearTimeout } from 'node:timers';

import type { IPresence, IBrokerNode } from '@rocket.chat/core-services';
import { License, ClientSafeError, ServiceClass, Settings, StatusVisibility } from '@rocket.chat/core-services';
import type { IUser } from '@rocket.chat/core-typings';
import { UserStatus } from '@rocket.chat/core-typings';
import { cronJobs } from '@rocket.chat/cron';
import { Logger } from '@rocket.chat/logger';
import { Users, UsersSessions } from '@rocket.chat/models';

import { normalizeStatusText } from './lib/normalizeStatusText';
import { type ClaimUpdate, processPresence } from './lib/presenceEngine';
import { PresenceReaper } from './lib/PresenceReaper';

const logger = new Logger('Presence');

const MAX_CONNECTIONS = 200;
const STATUS_EXPIRATION_JOB = 'presence-status-expiration';

type PresenceUser = Pick<
	IUser,
	| '_id'
	| 'username'
	| 'type'
	| 'roles'
	| 'status'
	| 'statusDefault'
	| 'statusSource'
	| 'statusText'
	| 'statusExpiresAt'
	| 'statusConnection'
	| 'statusId'
	| 'previousState'
>;

export class Presence extends ServiceClass implements IPresence {
	protected name = 'presence';

	private broadcastEnabled = true;

	private hasPresenceLicense = false;

	private hasScalabilityLicense = false;

	private hasLicense = false;

	private lostConTimeout?: NodeJS.Timeout;

	private connsPerInstance = new Map<string, number>();

	private peakConnections = 0;

	private reaper: PresenceReaper;

	private expirationScheduleToken?: symbol;

	constructor() {
		super();

		this.reaper = new PresenceReaper({
			batchSize: 500,
			staleThresholdMs: 5 * 60 * 1000, // 5 minutes
			onUpdate: (userIds) => this.handleReaperUpdates(userIds),
		});

		this.onEvent('watch.instanceStatus', async ({ clientAction, id, diff }): Promise<void> => {
			if (clientAction === 'removed') {
				this.connsPerInstance.delete(id);

				const affectedUsers = await this.removeLostConnections(id);
				affectedUsers.forEach((uid) => this.updateUserPresence(uid));
				return;
			}

			// always store the number of connections per instance so we can show correct in the UI
			if (diff && Object.hasOwn(diff, 'extraInformation.conns')) {
				this.connsPerInstance.set(id, diff['extraInformation.conns']);

				this.peakConnections = Math.max(this.peakConnections, this.getTotalConnections());
				void this.validateAvailability();
			}
		});

		this.onEvent('license.module', async ({ module, valid }) => {
			switch (module) {
				case 'unlimited-presence':
					this.hasPresenceLicense = valid;
					break;
				case 'scalability':
					this.hasScalabilityLicense = valid;
					break;
				default:
					return;
			}

			// The scalability module is also accepted as a way to enable the presence service for backwards compatibility
			this.hasLicense = this.hasPresenceLicense || this.hasScalabilityLicense;
			// broadcast should always be enabled if license is active (unless the troubleshoot setting is on)
			if (!this.broadcastEnabled && this.hasLicense) {
				await this.toggleBroadcast(true);
			}
		});
	}

	async onNodeDisconnected({ node }: { node: IBrokerNode }): Promise<void> {
		const affectedUsers = await this.removeLostConnections(node.id);
		return affectedUsers.forEach((uid) => this.updateUserPresence(uid));
	}

	override async started(): Promise<void> {
		this.reaper.start();
		this.lostConTimeout = setTimeout(async () => {
			const affectedUsers = await this.removeLostConnections();
			return affectedUsers.forEach((uid) => this.updateUserPresence(uid));
		}, 10000);

		try {
			await Settings.set('Presence_broadcast_disabled', false);

			this.hasScalabilityLicense = await License.hasModule('scalability');
			this.hasPresenceLicense = await License.hasModule('unlimited-presence');
			this.hasLicense = this.hasPresenceLicense || this.hasScalabilityLicense;
		} catch (e: unknown) {
			// ignore
		}

		await this.handleExpirationJob();
	}

	private async processExpiredStatuses(): Promise<void> {
		const expiredCursor = Users.findExpiredStatuses();
		for await (const user of expiredCursor) {
			await this.updateUserPresence(user, { type: 'endActive' });
		}
	}

	private async setupNextExpiration(): Promise<void> {
		const token = Symbol();
		this.expirationScheduleToken = token;

		const next = await Users.findNextStatusExpiration();

		// A newer reschedule superseded this token during the lookup; let it win.
		if (this.expirationScheduleToken !== token) {
			return;
		}

		await cronJobs.remove(STATUS_EXPIRATION_JOB);

		if (!next?.statusExpiresAt) {
			return;
		}

		await cronJobs.addAtTimestamp(STATUS_EXPIRATION_JOB, next.statusExpiresAt, () => this.handleExpirationJob());
	}

	private async handleExpirationJob(): Promise<void> {
		await this.processExpiredStatuses();
		await this.setupNextExpiration();
	}

	private async handleReaperUpdates(userIds: string[]): Promise<void> {
		const results = await Promise.allSettled(userIds.map((uid) => this.updateUserPresence(uid)));
		const fulfilled = results.filter((result) => result.status === 'fulfilled');
		const rejected = results.filter((result) => result.status === 'rejected');

		if (fulfilled.length > 0) {
			logger.debug({ msg: 'Successfully updated presence for users', count: fulfilled.length });
		}

		if (rejected.length > 0) {
			logger.error({
				msg: 'Failed to update presence for users',
				count: rejected.length,
				reasons: rejected.map(({ reason }): unknown => reason),
			});
		}
	}

	override async stopped(): Promise<void> {
		this.reaper.stop();
		this.expirationScheduleToken = undefined;
		await cronJobs.remove(STATUS_EXPIRATION_JOB);
		clearTimeout(this.lostConTimeout);
	}

	async toggleBroadcast(enabled: boolean): Promise<void> {
		if (!this.hasLicense && this.getTotalConnections() > MAX_CONNECTIONS) {
			throw new Error('Cannot enable broadcast when there are more than 200 connections');
		}
		this.broadcastEnabled = enabled;

		// update the setting only to turn it on, because it may have been disabled via the troubleshooting setting, which doesn't affect the setting
		if (enabled) {
			await Settings.set('Presence_broadcast_disabled', false);
		}
	}

	getConnectionCount(): { current: number; max: number } {
		return {
			current: this.getTotalConnections(),
			max: MAX_CONNECTIONS,
		};
	}

	async newConnection(
		uid: string | undefined,
		session: string | undefined,
		nodeId: string,
	): Promise<{ uid: string; connectionId: string } | undefined> {
		if (!uid || !session) {
			return;
		}

		await UsersSessions.addConnectionById(uid, {
			id: session,
			instanceId: nodeId,
			status: UserStatus.ONLINE,
		});

		await this.updateUserPresence(uid);
		return {
			uid,
			connectionId: session,
		};
	}

	async updateConnection(uid: string, connectionId: string): Promise<{ uid: string; connectionId: string } | undefined> {
		const query = {
			'_id': uid,
			'connections.id': connectionId,
		};

		const update = {
			$set: {
				'connections.$._updatedAt': new Date(),
			},
		};

		const result = await UsersSessions.updateOne(query, update);
		if (result.modifiedCount === 0) {
			return;
		}

		await this.updateUserPresence(uid);

		return { uid, connectionId };
	}

	async removeConnection(uid: string | undefined, session: string | undefined): Promise<{ uid: string; session: string } | undefined> {
		if (!uid || !session) {
			return;
		}
		await UsersSessions.removeConnectionById(uid, session);

		await this.updateUserPresence(uid);

		return {
			uid,
			session,
		};
	}

	async removeLostConnections(nodeID?: string): Promise<string[]> {
		if (nodeID) {
			const affectedUsers = await UsersSessions.findByInstanceId(nodeID).toArray();

			const { modifiedCount } = await UsersSessions.removeConnectionsFromInstanceId(nodeID);
			if (modifiedCount === 0) {
				return [];
			}

			return affectedUsers.map(({ _id }) => _id);
		}

		const nodes = (await this.api?.nodeList()) || [];

		const ids = nodes.filter((node) => node.available).map(({ id }) => id);
		if (ids.length === 0) {
			return [];
		}

		const affectedUsers = await UsersSessions.findByOtherInstanceIds(ids, { projection: { _id: 1 } }).toArray();

		const { modifiedCount } = await UsersSessions.removeConnectionsFromOtherInstanceIds(ids);
		if (modifiedCount === 0) {
			return [];
		}

		return affectedUsers.map(({ _id }) => _id);
	}

	/**
	 * Updates presence and reschedules the expiration job.
	 * All public methods should use this instead of calling updateUserPresence directly.
	 */
	private async updatePresenceAndReschedule(uid: string, claimUpdate: ClaimUpdate): Promise<boolean> {
		const result = await this.updateUserPresence(uid, claimUpdate);
		await this.setupNextExpiration();
		return result;
	}

	async setStatus(userId: string, statusDefault: UserStatus, statusText?: string, statusExpiresAt?: Date): Promise<boolean> {
		if (this.hasPresenceLicense && (await StatusVisibility.isPresenceDisabledFor(userId))) {
			throw new ClientSafeError('error-presence-disabled', 'Presence is disabled for this user', { method: 'setStatus' });
		}

		// Selecting 'online' without a status message clears any manual claim
		// and reverts to connection-driven presence.
		if (statusDefault === UserStatus.ONLINE && !statusText) {
			return this.clearActiveState(userId);
		}

		return this.setActiveState(userId, {
			statusDefault,
			statusSource: 'manual',
			...(statusText != null && { statusText: normalizeStatusText(statusText) }),
			...(statusExpiresAt && { statusExpiresAt }),
		});
	}

	/**
	 * Changes the status a user chose for themselves, within what the workspace allows users to choose.
	 */
	async setOwnStatus(userId: string, status?: UserStatus, statusText?: string): Promise<boolean> {
		if ((status != null && !Object.values(UserStatus).includes(status)) || (statusText != null && typeof statusText !== 'string')) {
			throw new ClientSafeError('error-invalid-status', 'Invalid status', { method: 'setUserStatus' });
		}

		if (statusText != null && !(await Settings.get<boolean>('Accounts_AllowUserStatusMessageChange'))) {
			throw new ClientSafeError('error-not-allowed', 'Not allowed', { method: 'setUserStatus' });
		}

		const user = await Users.findOneById(userId, { projection: { statusDefault: 1 } });
		if (!user) {
			throw new ClientSafeError('error-invalid-user', 'Invalid user', { method: 'setUserStatus' });
		}

		const effectiveStatus = status || user.statusDefault || UserStatus.ONLINE;
		if (effectiveStatus === UserStatus.OFFLINE && !(await Settings.get<boolean>('Accounts_AllowInvisibleStatusOption'))) {
			throw new ClientSafeError('error-status-not-allowed', 'Invisible status is disabled', { method: 'setUserStatus' });
		}

		return this.setStatus(userId, effectiveStatus, statusText);
	}

	/**
	 * Applies a presence claim from a source (manual, external, internal).
	 */
	async setActiveState(
		userId: string,
		newState: Pick<IUser, 'statusDefault' | 'statusSource' | 'statusText' | 'statusExpiresAt' | 'statusId'>,
	): Promise<boolean> {
		if (newState.statusExpiresAt) {
			const expiresAt = new Date(newState.statusExpiresAt).getTime();
			if (Number.isNaN(expiresAt) || expiresAt <= Date.now()) {
				throw new Error('statusExpiresAt must be a future date');
			}
		}

		return this.updatePresenceAndReschedule(userId, {
			type: 'setActive',
			newState: {
				...newState,
				...(newState.statusText != null && { statusText: normalizeStatusText(newState.statusText) }),
			},
		});
	}

	/**
	 * Ends a presence claim. With `statusId`, only that claim is affected (so concurrent voice/video
	 * claims end in either order); without it, the displaced claim is restored.
	 */
	async endActiveState(userId: string, statusId?: string, expectedStatusExpiresAt?: Date | null): Promise<boolean> {
		return this.updatePresenceAndReschedule(userId, {
			type: 'endActive',
			...(statusId && { statusId }),
			...(expectedStatusExpiresAt !== undefined && { expectedStatusExpiresAt }),
		});
	}

	/**
	 * Removes all presence claims and resets to "Online" with no text.
	 */
	async clearActiveState(userId: string): Promise<boolean> {
		return this.updatePresenceAndReschedule(userId, { type: 'clearActive' });
	}

	async setConnectionStatus(uid: string, status: UserStatus, session: string): Promise<boolean> {
		const result = await UsersSessions.updateConnectionStatusById(uid, session, status);

		await this.updateUserPresence(uid);

		return !!result.modifiedCount;
	}

	/**
	 * Low-level presence update. Does not reschedule the expiration job.
	 * Prefer {@link updatePresenceAndReschedule} for public-facing methods.
	 */
	private async updateUserPresence(uidOrUser: string | PresenceUser, claimUpdate?: ClaimUpdate): Promise<boolean> {
		// Claim writes are conditional on the precedence fields read for the decision: if a newer
		// manual/external claim lands between the read and the write, the guard misses and we
		// recompute against the fresh state instead of overwriting it (e.g. an external calendar
		// refresh must not replace a just-chosen Invisible).
		for (let attempt = 0; attempt < 3; attempt++) {
			const user =
				attempt === 0 && typeof uidOrUser !== 'string'
					? uidOrUser
					: await Users.findOneById<PresenceUser>(typeof uidOrUser === 'string' ? uidOrUser : uidOrUser._id, {
							projection: {
								username: 1,
								type: 1,
								roles: 1,
								status: 1,
								statusDefault: 1,
								statusSource: 1,
								statusText: 1,
								statusExpiresAt: 1,
								statusConnection: 1,
								statusId: 1,
								previousState: 1,
							},
						});
			if (!user) {
				return false;
			}

			const userSessions = await UsersSessions.findOneById(user._id);
			const sessions = userSessions?.connections ?? [];

			const result = processPresence(user, sessions, claimUpdate);
			if (Object.keys(result.values).length === 0) {
				return false;
			}

			const snapshot = <T>(value: T | undefined) => (value === undefined ? { $exists: false } : value);
			const guard = claimUpdate
				? {
						statusDefault: snapshot(user.statusDefault),
						statusSource: snapshot(user.statusSource),
						statusId: snapshot(user.statusId),
						statusExpiresAt: snapshot(user.statusExpiresAt),
						previousState: snapshot(user.previousState),
					}
				: undefined;

			const updatedUser = await Users.updatePresenceAndStatus(user._id, result.values, result.clear, guard);
			if (updatedUser) {
				this.broadcast(updatedUser, user.status);
				return true;
			}
			if (!claimUpdate) {
				return false;
			}
			// The expiration job passes the expired user snapshot with an endActive that has no
			// statusId, so it names no specific claim: retrying against fresh state would end
			// whatever claim is current then (a just-chosen Invisible, or the manual status
			// another instance already restored) instead of the expired one. A guard miss
			// means the expired claim is already gone, so stop here.
			if (typeof uidOrUser !== 'string') {
				return false;
			}
		}
		return false;
	}

	private broadcast(
		user: Pick<IUser, '_id' | 'username' | 'status' | 'statusText' | 'statusSource' | 'statusExpiresAt' | 'roles'>,
		previousStatus: UserStatus | undefined,
	): void {
		if (!this.broadcastEnabled) {
			return;
		}
		void this.api?.broadcast('presence.status', {
			user,
			previousStatus,
		});
	}

	private async validateAvailability(): Promise<void> {
		if (this.hasLicense) {
			return;
		}

		if (this.getTotalConnections() > MAX_CONNECTIONS) {
			this.broadcastEnabled = false;

			await Settings.set('Presence_broadcast_disabled', true);
		}
	}

	private getTotalConnections(): number {
		return Array.from(this.connsPerInstance.values()).reduce((acc, conns) => acc + conns, 0);
	}

	getPeakConnections(reset = false): number {
		const peak = this.peakConnections;
		if (reset) {
			this.resetPeakConnections();
		}
		return peak;
	}

	resetPeakConnections(): void {
		this.peakConnections = 0;
	}
}
