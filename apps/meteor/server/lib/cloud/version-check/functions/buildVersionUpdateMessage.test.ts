import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'expect';
import { fn } from 'jest-mock';

import { requireFresh } from '../../../../../tests/mocks/utils/requireFresh';

const sendMessagesToAdmins = fn();

let originalTestMode: string | undefined;

const mockInfoVersion = fn(() => '7.5.0');

const mockSetBannersInBulk = fn();
const mockFindUsersInRolesWithQuery = fn();

const mockSettingsGet = fn();

let buildVersionUpdateMessage: typeof import('./buildVersionUpdateMessage').buildVersionUpdateMessage;

describe('buildVersionUpdateMessage', () => {
	before(() => {
		mock.module('../../../../../rocketchat.info', {
			exports: {
				Info: {
					get version() {
						return mockInfoVersion();
					},
				},
			},
		});
		mock.module('../../../../settings', {
			exports: {
				settings: {
					get: (key: string) => mockSettingsGet(key),
				},
			},
		});
		mock.module('../../../i18n', {
			exports: {
				i18n: {
					t: fn((key) => key),
				},
			},
		});
		mock.module('../../../sendMessagesToAdmins', {
			exports: {
				sendMessagesToAdmins,
			},
		});
		mock.module('../../../../settings/lib/auditedSettingUpdates', {
			exports: {
				updateAuditedBySystem: fn(() => () => Promise.resolve({ modifiedCount: 0 })),
			},
		});
		mock.module('../../../notifyListener', {
			exports: {
				notifyOnSettingChangedById: fn(),
			},
		});
		buildVersionUpdateMessage = requireFresh<typeof import('./buildVersionUpdateMessage')>(
			require,
			'./buildVersionUpdateMessage',
		).buildVersionUpdateMessage;
	});
	after(() => mock.restoreAll());

	before(() => {
		mockModel('Settings', {
			updateValueById: fn(async () => ({ modifiedCount: 0 })),
		});
		mockModel('Users', {
			findUsersInRolesWithQuery: () => mockFindUsersInRolesWithQuery(),
			setBannersInBulk: (updates: unknown) => mockSetBannersInBulk(updates),
		});
	});

	// Delete the TEST_MODE environment variable so buildVersionUpdateMessage()
	// doesn't return early (see line 40 in buildVersionUpdateMessage.ts)
	before(() => {
		originalTestMode = process.env.TEST_MODE;
		delete process.env.TEST_MODE;
	});

	after(() => {
		if (originalTestMode === undefined) {
			delete process.env.TEST_MODE;
		} else {
			process.env.TEST_MODE = originalTestMode;
		}
	});

	beforeEach(() => {
		mockInfoVersion.mockClear();
		mockSetBannersInBulk.mockClear();
		mockFindUsersInRolesWithQuery.mockClear();
		mockSettingsGet.mockClear();
		sendMessagesToAdmins.mockClear();
		mockInfoVersion.mockReturnValue('7.5.0');
		mockSettingsGet.mockReturnValue('7.0.0');
	});

	describe('cleanupOutdatedVersionUpdateBanners', () => {
		it('should remove outdated version banners (<= current installed)', async () => {
			const admin = { _id: 'admin1', banners: { 'versionUpdate-6_2_0': { id: 'versionUpdate-6_2_0' } } };
			mockFindUsersInRolesWithQuery.mockReturnValue([admin]);

			await buildVersionUpdateMessage([]);

			expect(mockSetBannersInBulk).toHaveBeenCalledWith([{ userId: 'admin1', banners: {} }]);
		});

		it('should keep version banners > current installed', async () => {
			const admin = { _id: 'admin1', banners: { 'versionUpdate-8_0_0': { id: 'versionUpdate-8_0_0' } } };
			mockFindUsersInRolesWithQuery.mockReturnValue([admin]);

			await buildVersionUpdateMessage([]);

			expect(mockSetBannersInBulk).not.toHaveBeenCalled();
		});

		it('should remove banners with invalid semver version IDs', async () => {
			const admin = { _id: 'admin1', banners: { 'versionUpdate-invalid_version': { id: 'versionUpdate-invalid_version' } } };
			mockFindUsersInRolesWithQuery.mockReturnValue([admin]);

			await buildVersionUpdateMessage([]);

			expect(mockSetBannersInBulk).toHaveBeenCalledWith([{ userId: 'admin1', banners: {} }]);
		});
	});

	describe('version sorting', () => {
		it('should process versions in descending order (highest first)', async () => {
			mockFindUsersInRolesWithQuery.mockReturnValue([]);

			await buildVersionUpdateMessage([
				{ version: '7.6.0', security: false, infoUrl: 'https://example.com/7.6.0' },
				{ version: '8.0.0', security: false, infoUrl: 'https://example.com/8.0.0' },
				{ version: '7.8.0', security: false, infoUrl: 'https://example.com/7.8.0' },
			]);

			expect(sendMessagesToAdmins).toHaveBeenCalledTimes(1);
			expect(sendMessagesToAdmins).toHaveBeenCalledWith(
				expect.objectContaining({
					banners: expect.arrayContaining([
						expect.objectContaining({
							id: 'versionUpdate-8_0_0',
						}),
					]),
				}),
			);
		});
	});
});
