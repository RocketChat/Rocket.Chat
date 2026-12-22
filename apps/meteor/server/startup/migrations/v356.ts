import { Settings } from '@rocket.chat/models';

import { addMigration } from '../../lib/migrations';

addMigration({
	version: 356,
	name: 'Remove the unused bot user fields setting and Bots group',
	async up() {
		await Settings.removeById('BotHelpers_userFields');
		await Settings.removeById('Bots');
	},
});
