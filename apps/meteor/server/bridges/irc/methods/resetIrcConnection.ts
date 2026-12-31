import { ClientSafeError } from '@rocket.chat/core-services';
import type { ServerMethods } from '@rocket.chat/ddp-client';
import { Settings, Users } from '@rocket.chat/models';

import { hasPermissionAsync } from '../../../lib/authorization/hasPermission';
import { methodDeprecationLogger } from '../../../lib/deprecationWarningLogger';
import { registerMethods } from '../../../lib/methods/invokeMethod';
import { notifyOnSettingChangedById } from '../../../lib/notifyListener';
import { settings } from '../../../settings';
import { updateAuditedByUser } from '../../../settings/lib/auditedSettingUpdates';
import { startIrcBridge } from '../startIrcBridge';

declare module '@rocket.chat/ddp-client' {
	interface ServerMethods {
		resetIrcConnection(): { message: string; params: unknown[] };
	}
}

registerMethods<ServerMethods>({
	async resetIrcConnection() {
		methodDeprecationLogger.method('resetIrcConnection', '10.0.0', '/v1/ircConnection.reset');
		const ircEnabled = Boolean(settings.get('IRC_Enabled'));
		const uid = this.userId;

		if (!uid) {
			throw new ClientSafeError('error-unauthenticated', 'Unauthenticated', { method: 'resetIrcConnection' });
		}

		if (!(await hasPermissionAsync(uid, 'edit-privileged-setting'))) {
			throw new ClientSafeError('error-not-allowed', 'Not allowed', { method: 'resetIrcConnection' });
		}

		const user = await Users.findOneById(uid);
		if (!user?.username) {
			throw new ClientSafeError('error-invalid-user', 'Invalid user', { method: 'resetIrcConnection' });
		}

		const auditSettingOperation = updateAuditedByUser({
			_id: uid,
			username: user.username,
			ip: this.connection?.clientAddress || '',
			useragent: this.connection?.httpHeaders['user-agent'] || '',
		});

		const updatedLastPingValue = await auditSettingOperation(Settings.updateValueById, 'IRC_Bridge_Last_Ping', new Date(0), {
			upsert: true,
		});
		if (updatedLastPingValue.modifiedCount || updatedLastPingValue.upsertedCount) {
			void notifyOnSettingChangedById('IRC_Bridge_Last_Ping');
		}

		const updatedResetTimeValue = await auditSettingOperation(Settings.updateValueById, 'IRC_Bridge_Reset_Time', new Date(), {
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

		setTimeout(() => void startIrcBridge(), 300);

		return {
			message: 'Connection_Reset',
			params: [],
		};
	},
});
