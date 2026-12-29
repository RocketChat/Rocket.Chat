import { Settings } from '@rocket.chat/models';
import { canonicalizeTimezone } from '@rocket.chat/tools';

import { addMigration } from '../../lib/migrations';
import { updateAuditedBySystem } from '../../settings/lib/auditedSettingUpdates';

addMigration({
	version: 357,
	name: 'Replace the time zone aliases that the Smarsh setting no longer offers with their canonical names',
	async up() {
		const timezone = await Settings.getValueById<string>('Smarsh_Timezone');
		if (!timezone) {
			return;
		}

		await updateAuditedBySystem({
			reason: 'Migration 357',
		})(Settings.updateValueById, 'Smarsh_Timezone', canonicalizeTimezone(timezone));
	},
});
