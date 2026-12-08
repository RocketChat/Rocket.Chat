import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { requireFresh } from '../../../../../tests/mocks/utils/requireFresh';

const sendMessagesToAdmins = sinon.stub();

let originalTestMode: string | undefined;

const mockInfoVersion = sinon.stub().returns('7.5.0');

const mockSetBannersInBulk = sinon.stub();
const mockFindUsersInRolesWithQuery = sinon.stub();

const mockSettingsGet = sinon.stub();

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
					t: sinon.stub().callsFake((key) => key),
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
				updateAuditedBySystem: sinon.stub().callsFake(() => () => Promise.resolve({ modifiedCount: 0 })),
			},
		});
		mock.module('../../../notifyListener', {
			exports: {
				notifyOnSettingChangedById: sinon.stub(),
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
			updateValueById: sinon.stub().callsFake(async () => ({ modifiedCount: 0 })),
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
		mockInfoVersion.resetHistory();
		mockSetBannersInBulk.resetHistory();
		mockFindUsersInRolesWithQuery.resetHistory();
		mockSettingsGet.resetHistory();
		sendMessagesToAdmins.resetHistory();
		mockInfoVersion.returns('7.5.0');
		mockSettingsGet.returns('7.0.0');
	});

	describe('cleanupOutdatedVersionUpdateBanners', () => {
		it('should remove outdated version banners (<= current installed)', async () => {
			const admin = { _id: 'admin1', banners: { 'versionUpdate-6_2_0': { id: 'versionUpdate-6_2_0' } } };
			mockFindUsersInRolesWithQuery.returns([admin]);

			await buildVersionUpdateMessage([]);

			sinon.assert.calledWithExactly(mockSetBannersInBulk, [{ userId: 'admin1', banners: {} }]);
		});

		it('should keep version banners > current installed', async () => {
			const admin = { _id: 'admin1', banners: { 'versionUpdate-8_0_0': { id: 'versionUpdate-8_0_0' } } };
			mockFindUsersInRolesWithQuery.returns([admin]);

			await buildVersionUpdateMessage([]);

			expect(mockSetBannersInBulk.called).to.be.false;
		});

		it('should remove banners with invalid semver version IDs', async () => {
			const admin = { _id: 'admin1', banners: { 'versionUpdate-invalid_version': { id: 'versionUpdate-invalid_version' } } };
			mockFindUsersInRolesWithQuery.returns([admin]);

			await buildVersionUpdateMessage([]);

			sinon.assert.calledWithExactly(mockSetBannersInBulk, [{ userId: 'admin1', banners: {} }]);
		});
	});

	describe('version sorting', () => {
		it('should process versions in descending order (highest first)', async () => {
			mockFindUsersInRolesWithQuery.returns([]);

			await buildVersionUpdateMessage([
				{ version: '7.6.0', security: false, infoUrl: 'https://example.com/7.6.0' },
				{ version: '8.0.0', security: false, infoUrl: 'https://example.com/8.0.0' },
				{ version: '7.8.0', security: false, infoUrl: 'https://example.com/7.8.0' },
			]);

			expect(sendMessagesToAdmins.callCount).to.equal(1);
			sinon.assert.calledWithExactly(
				sendMessagesToAdmins,
				sinon.match({
					banners: sinon.match.some(sinon.match({ id: 'versionUpdate-8_0_0' })),
				}),
			);
		});
	});
});
