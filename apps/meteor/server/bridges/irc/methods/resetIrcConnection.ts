import { ClientSafeError } from '@rocket.chat/core-services';
import type { ServerMethods } from '@rocket.chat/ddp-client';
import { Logger } from '@rocket.chat/logger';
import { Settings } from '@rocket.chat/models';
import { Meteor } from 'meteor/meteor';

import { hasPermissionAsync } from '../../../lib/authorization/hasPermission';
import { notifyOnSettingChangedById } from '../../../lib/notifyListener';
import { settings } from '../../../settings';
import { updateAuditedByUser } from '../../../settings/lib/auditedSettingUpdates';
import { startIrcBridge, stopIrcBridge } from '../startIrcBridge';

declare module '@rocket.chat/ddp-client' {
	interface ServerMethods {
		resetIrcConnection(): { message: string; params: unknown[] };
	}
}

const logger = new Logger('IRC Bridge');
let pendingStartTimer: ReturnType<typeof setTimeout> | undefined;
let pendingRetryTimer: ReturnType<typeof setTimeout> | undefined;

Meteor.methods<ServerMethods>({
	async resetIrcConnection() {
		const ircEnabled = Boolean(settings.get('IRC_Enabled'));
		const uid = Meteor.userId();

		if (!uid) {
			throw new ClientSafeError('error-unauthenticated', 'Unauthenticated', { method: 'resetIrcConnection' });
		}

		if (!(await hasPermissionAsync(uid, 'edit-privileged-setting'))) {
			throw new ClientSafeError('error-not-allowed', 'Not allowed', { method: 'resetIrcConnection' });
		}

		const user = await Meteor.userAsync();
		if (!user?.username) {
			throw new ClientSafeError('error-invalid-user', 'Invalid user', { method: 'resetIrcConnection' });
		}

		const auditSettingOperation = updateAuditedByUser({
			_id: uid,
			username: user.username,
			ip: this.connection?.clientAddress || '',
			useragent: this.connection?.httpHeaders['user-agent'] || '',
		});

		clearTimeout(pendingStartTimer);
		pendingStartTimer = undefined;
		clearTimeout(pendingRetryTimer);
		pendingRetryTimer = undefined;

		const stoppedLocal = await stopIrcBridge();
		const lastPing = stoppedLocal ? null : await Settings.findOneById<{ value: Date }>('IRC_Bridge_Last_Ping');
		const lastPingAgeMs = lastPing?.value ? Math.abs(Date.now() - lastPing.value.getTime()) : undefined;
		const hasActiveRemoteBridge = lastPingAgeMs !== undefined && lastPingAgeMs < 1000 * 30;

		if (!hasActiveRemoteBridge) {
			const updatedLastPingValue = await auditSettingOperation(Settings.updateValueById, 'IRC_Bridge_Last_Ping', new Date(0), {
				upsert: true,
			});
			if (updatedLastPingValue.modifiedCount || updatedLastPingValue.upsertedCount) {
				void notifyOnSettingChangedById('IRC_Bridge_Last_Ping');
			}
		}

		const resetTime = new Date();
		const updatedResetTimeValue = await auditSettingOperation(Settings.updateValueById, 'IRC_Bridge_Reset_Time', resetTime, {
			upsert: true,
		});
		if (updatedResetTimeValue.modifiedCount || updatedResetTimeValue.upsertedCount) {
			void notifyOnSettingChangedById('IRC_Bridge_Reset_Time');
		}

		if (!ircEnabled) {
			return {
				message: 'Connection_Closed',
				params: [],
			};
		}

		pendingStartTimer = setTimeout(() => {
			pendingStartTimer = undefined;
			void startIrcBridge({ resetTime });
		}, 300);

		if (hasActiveRemoteBridge && lastPing?.value) {
			const retryDelayMs = Math.max(3_500, lastPing.value.getTime() + 1000 * 30 - Date.now() + 500);
			pendingRetryTimer = setTimeout(() => {
				pendingRetryTimer = undefined;
				void (async () => {
					try {
						if (!settings.get('IRC_Enabled')) {
							return;
						}
						const [currentReset, currentClaim] = await Promise.all([
							Settings.findOneById<{ value: Date }>('IRC_Bridge_Reset_Time'),
							Settings.findOneById<{ value: Date }>('IRC_Bridge_Reset_Claimed'),
						]);
						if (currentReset?.value && currentReset.value > resetTime) {
							return;
						}
						if (currentClaim?.value && currentClaim.value >= resetTime) {
							return;
						}
						await startIrcBridge({ resetTime });
					} catch (err) {
						logger.error({ msg: 'Failed to retry IRC bridge start after reset', err });
					}
				})();
			}, retryDelayMs);
		}

		return {
			message: 'Connection_Reset',
			params: [],
		};
	},
});
