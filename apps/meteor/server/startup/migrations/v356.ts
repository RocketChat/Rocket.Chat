import { Permissions, Settings } from '@rocket.chat/models';

import { addMigration } from '../../lib/migrations';

addMigration({
	version: 356,
	name: 'Rename the Outlook_Calendar settings group to Microsoft_Exchange',
	async up() {
		const group = await Settings.findOneById('Outlook_Calendar');
		if (group) {
			await Settings.insertIfNotExists({
				...group,
				_id: 'Microsoft_Exchange',
				i18nLabel: 'Microsoft_Exchange',
				i18nDescription: 'Microsoft_Exchange_Description',
			});

			// Roles delegated on the old group keep seeing the renamed one.
			const permission = await Permissions.findOneById('change-setting-Outlook_Calendar', { projection: { roles: 1 } });
			await Permissions.updateOne(
				{ _id: 'change-setting-Microsoft_Exchange' },
				{
					$set: { level: 'settings', settingId: 'Microsoft_Exchange' },
					$addToSet: { roles: { $each: permission?.roles ?? [] } },
				},
				{ upsert: true },
			);
			await Permissions.removeById('change-setting-Outlook_Calendar');
		}

		await Settings.updateMany({ group: 'Outlook_Calendar' }, { $set: { group: 'Microsoft_Exchange' } });
		await Permissions.updateMany(
			{ groupPermissionId: 'change-setting-Outlook_Calendar' },
			{ $set: { group: 'Microsoft_Exchange', groupPermissionId: 'change-setting-Microsoft_Exchange' } },
		);
		await Settings.removeById('Outlook_Calendar');
	},
});
