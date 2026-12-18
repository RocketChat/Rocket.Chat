import { settingsRegistry } from '.';

export const createBotsSettings = () =>
	settingsRegistry.addGroup('Bots', async function () {
		// TODO: Remove the BotHelpers_userFields setting on v10
		await this.add('BotHelpers_userFields', '_id, name, username, emails, language, utcOffset', {
			type: 'string',
			section: 'Helpers',
			i18nLabel: 'BotHelpers_userFields',
			i18nDescription: 'BotHelpers_userFields_Description',
			alert: 'BotHelpers_userFields_Deprecation_Alert',
		});
	});
