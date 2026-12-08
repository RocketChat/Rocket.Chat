import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { ProxiedApp } from '@rocket.chat/apps/dist/server/ProxiedApp';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'expect';
import { fn } from 'jest-mock';

import { requireFresh } from '../../../tests/mocks/utils/requireFresh';

const mockSendMessagesToAdmins = fn();

const makeApp = (hasErrors: boolean) =>
	({
		getLatestLicenseValidationResult: fn().mockReturnValue({ hasErrors }),
	}) as unknown as ProxiedApp;

describe('notifyAdminsAboutInvalidApps', () => {
	let notifyAdminsAboutInvalidApps: (typeof import('./notifyAdminsAboutInvalidApps'))['notifyAdminsAboutInvalidApps'];

	before(() => {
		mockModel('Users', { removeBannerById: fn() });
		mock.module('../../../server/lib/i18n', {
			exports: {
				i18n: { t: (key: string) => key },
			},
		});
		mock.module('../../../server/lib/sendMessagesToAdmins', {
			exports: {
				sendMessagesToAdmins: mockSendMessagesToAdmins,
			},
		});
		({ notifyAdminsAboutInvalidApps } = requireFresh<typeof import('./notifyAdminsAboutInvalidApps')>(
			require,
			'./notifyAdminsAboutInvalidApps',
		));
	});

	after(() => {
		mock.restoreAll();
	});

	beforeEach(() => {
		mockSendMessagesToAdmins.mockClear();
	});

	it('should not notify admins when no app has license errors', async () => {
		await notifyAdminsAboutInvalidApps([makeApp(false)]);

		expect(mockSendMessagesToAdmins).not.toHaveBeenCalled();
	});

	it('should return the apps when no app has license errors so the next step in the cron chain receives them', async () => {
		const apps = [makeApp(false)];

		await expect(notifyAdminsAboutInvalidApps(apps)).resolves.toBe(apps);
	});

	it('should notify admins and return the apps when an app has license errors', async () => {
		const apps = [makeApp(false), makeApp(true)];

		await expect(notifyAdminsAboutInvalidApps(apps)).resolves.toBe(apps);

		expect(mockSendMessagesToAdmins).toHaveBeenCalledTimes(1);
	});

	it('should return undefined when apps are not provided', async () => {
		await expect(notifyAdminsAboutInvalidApps(undefined)).resolves.toBeUndefined();
	});
});
