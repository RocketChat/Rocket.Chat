import { Settings } from '@rocket.chat/models';

import { addMigration } from '../../lib/migrations';

addMigration({
	version: 357,
	name: 'Remove the deprecated BotHelpers_userFields setting',
	async up() {
		await Settings.removeById('BotHelpers_userFields');
	},
});