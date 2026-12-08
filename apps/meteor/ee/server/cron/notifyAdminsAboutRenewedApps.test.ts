import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { ProxiedApp } from '@rocket.chat/apps/dist/server/ProxiedApp';
import { AppStatus } from '@rocket.chat/apps-engine/definition/AppStatus';
import { expect } from 'chai';
import sinon from 'sinon';

import { requireFresh } from '../../../tests/mocks/utils/requireFresh';

const mockSendMessagesToAdmins = sinon.stub();

const makeApp = (status: AppStatus, previousStatus: AppStatus) =>
	({
		getStatus: sinon.stub<unknown[], Promise<unknown>>().resolves(status),
		getPreviousStatus: sinon.stub().returns(previousStatus),
	}) as unknown as ProxiedApp;

describe('notifyAdminsAboutRenewedApps', () => {
	let notifyAdminsAboutRenewedApps: (typeof import('./notifyAdminsAboutRenewedApps'))['notifyAdminsAboutRenewedApps'];

	before(() => {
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
		({ notifyAdminsAboutRenewedApps } = requireFresh<typeof import('./notifyAdminsAboutRenewedApps')>(
			require,
			'./notifyAdminsAboutRenewedApps',
		));
	});

	after(() => {
		mock.restoreAll();
	});

	beforeEach(() => {
		mockSendMessagesToAdmins.resetHistory();
	});

	it('should not notify admins when no app was previously INVALID_LICENSE_DISABLED', async () => {
		await notifyAdminsAboutRenewedApps([
			makeApp(AppStatus.DISABLED, AppStatus.MANUALLY_DISABLED),
			makeApp(AppStatus.AUTO_ENABLED, AppStatus.INITIALIZED),
		]);

		expect(mockSendMessagesToAdmins.called).to.be.false;
	});

	it('should not notify admins when the app was INVALID_LICENSE_DISABLED but is not DISABLED now', async () => {
		await notifyAdminsAboutRenewedApps([makeApp(AppStatus.INVALID_LICENSE_DISABLED, AppStatus.INVALID_LICENSE_DISABLED)]);

		expect(mockSendMessagesToAdmins.called).to.be.false;
	});

	it('should notify admins when an app moved from INVALID_LICENSE_DISABLED to DISABLED', async () => {
		await notifyAdminsAboutRenewedApps([
			makeApp(AppStatus.AUTO_ENABLED, AppStatus.INITIALIZED),
			makeApp(AppStatus.DISABLED, AppStatus.INVALID_LICENSE_DISABLED),
		]);

		expect(mockSendMessagesToAdmins.callCount).to.equal(1);
	});

	it('should not notify admins when apps are not provided', async () => {
		await notifyAdminsAboutRenewedApps(undefined);

		expect(mockSendMessagesToAdmins.called).to.be.false;
	});
});
