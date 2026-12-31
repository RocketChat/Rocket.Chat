import { settingsRegistry } from '.';

export const createThreadSettings = () =>
	settingsRegistry.addGroup('Threads', async function () {
		await this.add('Threads_enabled', true, {
			group: 'Threads',
			i18nLabel: 'Enable',
			type: 'boolean',
			public: true,
		});
		await this.add('Threads_Mark_Room_Unread_For_Non_Followers', false, {
			group: 'Threads',
			type: 'boolean',
			public: false,
			enableQuery: { _id: 'Threads_enabled', value: true },
		});
	});
