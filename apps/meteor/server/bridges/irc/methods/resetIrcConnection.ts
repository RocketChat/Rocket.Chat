import { ClientSafeError } from '@rocket.chat/core-services';
import type { ServerMethods } from '@rocket.chat/ddp-client';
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

		const stoppedLocal = await stopIrcBridge();
		const lastPing = stoppedLocal ? null : await Settings.findOneById<{ value: Date }>('IRC_Bridge_Last_Ping');
		const hasActiveRemoteBridge = Boolean(lastPing?.value && Math.abs(Date.now() - lastPing.value.getTime()) < 1000 * 30);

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

		setTimeout(() => void startIrcBridge({ resetTime }), 300);

		return {
			message: 'Connection_Reset',
			params: [],
		};
	},
});
