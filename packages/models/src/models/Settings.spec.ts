import type { Db } from 'mongodb';

import { SettingsRaw } from './Settings';

// `BaseRaw` imports `..`, whose barrel pulls in every model and cycles back here.
jest.mock('..', () => ({
	getCollectionName: (name: string) => name,
	UpdaterImpl: class {},
}));

const updateOne = jest.fn();
const findOneAndUpdate = jest.fn();
const db = {
	collection: () => ({ createIndexes: jest.fn().mockResolvedValue(undefined), updateOne, findOneAndUpdate }),
} as unknown as Db;

const filterOf = (mock: jest.Mock) => mock.mock.calls[0][0];

describe('SettingsRaw', () => {
	beforeEach(() => {
		updateOne.mockReset().mockResolvedValue({ matchedCount: 1, modifiedCount: 1 });
		findOneAndUpdate.mockReset().mockResolvedValue(null);
	});

	// The server keeps its own bookkeeping in settings, which must persist even when a deployment blocks every setting
	describe('writes the server makes on its own', () => {
		it('should update the value of a blocked setting', async () => {
			await new SettingsRaw(db).updateValueById('Show_Setup_Wizard', 'in_progress');

			expect(filterOf(updateOne)).toEqual({ _id: 'Show_Setup_Wizard', value: { $ne: 'in_progress' } });
		});

		it('should increment the value of a blocked setting', async () => {
			await new SettingsRaw(db).incrementValueById('Livechat_guest_count', 1, { returnDocument: 'after' });

			expect(filterOf(findOneAndUpdate)).toEqual({ _id: 'Livechat_guest_count' });
		});

		it('should add an option to a blocked setting', async () => {
			await new SettingsRaw(db).addOptionValueById('Livechat_Routing_Method', { key: 'Load_Balancing', i18nLabel: 'Load_Balancing' });

			expect(filterOf(updateOne)).toEqual({ _id: 'Livechat_Routing_Method' });
		});

		it('should reset the value of a blocked setting', async () => {
			await new SettingsRaw(db).resetValueById('uniqueID', 'new-id');

			expect(filterOf(updateOne)).toEqual({ _id: 'uniqueID', value: { $ne: 'new-id' } });
		});
	});

	describe('writes an admin, an API client or an app asks for', () => {
		it('should leave a blocked setting untouched when updating its value', async () => {
			await new SettingsRaw(db).updateValueNotBlockedById('Site_Url', 'https://chat.example.com');

			expect(filterOf(updateOne)).toEqual({ _id: 'Site_Url', value: { $ne: 'https://chat.example.com' }, blocked: { $ne: true } });
		});

		it('should leave a blocked setting untouched when incrementing its value', async () => {
			await new SettingsRaw(db).incrementValueNotBlockedById('App_Counter', 2, { returnDocument: 'after' });

			expect(filterOf(findOneAndUpdate)).toEqual({ _id: 'App_Counter', blocked: { $ne: true } });
		});

		it('should leave a blocked setting untouched when updating a visible setting', async () => {
			await new SettingsRaw(db).updateValueNotHiddenById('Site_Name', 'Chat');

			expect(filterOf(updateOne)).toEqual({ _id: 'Site_Name', hidden: { $ne: true }, blocked: { $ne: true } });
		});

		it('should leave a blocked setting untouched when updating its options', async () => {
			await new SettingsRaw(db).updateOptionsById('theme-color-primary', { editor: 'color' });

			expect(filterOf(updateOne)).toEqual({ _id: 'theme-color-primary', blocked: { $ne: true } });
		});
	});
});
