import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { ProxiedApp } from '@rocket.chat/apps/dist/server/ProxiedApp';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { requireFresh } from '../../../tests/mocks/utils/requireFresh';

const mockSendMessagesToAdmins = sinon.stub();

const makeApp = (hasErrors: boolean) =>
	({
		getLatestLicenseValidationResult: sinon.stub().returns({ hasErrors }),
	}) as unknown as ProxiedApp;

describe('notifyAdminsAboutInvalidApps', () => {
	let notifyAdminsAboutInvalidApps: (typeof import('./notifyAdminsAboutInvalidApps'))['notifyAdminsAboutInvalidApps'];

	before(() => {
		mockModel('Users', { removeBannerById: sinon.stub() });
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
		mockSendMessagesToAdmins.resetHistory();
	});

	it('should not notify admins when no app has license errors', async () => {
		await notifyAdminsAboutInvalidApps([makeApp(false)]);

		expect(mockSendMessagesToAdmins.called).to.be.false;
	});

	it('should return the apps when no app has license errors so the next step in the cron chain receives them', async () => {
		const apps = [makeApp(false)];

		await expect(notifyAdminsAboutInvalidApps(apps)).to.eventually.equal(apps);
	});

	it('should notify admins and return the apps when an app has license errors', async () => {
		const apps = [makeApp(false), makeApp(true)];

		await expect(notifyAdminsAboutInvalidApps(apps)).to.eventually.equal(apps);

		expect(mockSendMessagesToAdmins.callCount).to.equal(1);
	});

	it('should return undefined when apps are not provided', async () => {
		await expect(notifyAdminsAboutInvalidApps(undefined)).to.eventually.be.undefined;
	});
});
