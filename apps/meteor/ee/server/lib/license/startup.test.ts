import { after, before, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const License = {
	onValidateLicense: sinon.stub(),
	onInvalidateLicense: sinon.stub(),
	onRemoveLicense: sinon.stub(),
	setLicenseLimitCounter: sinon.stub(),
};
const notifyOnSettingChangedById = sinon.stub();

let startLicense: () => Promise<void>;

describe('startLicense', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', { exports: { api: {} } });
		mock.module('@rocket.chat/license', { exports: { License } });
		mock.module('./lib/getAppCount', { exports: {} });
		mock.module('../../../../server/lib/callbacks', { exports: {} });
		mock.module('../../../../server/lib/cloud/syncWorkspace', { exports: {} });
		mock.module('../../../../server/lib/logger/system', { exports: {} });
		mock.module('../../../../server/lib/notifyListener', { exports: { notifyOnSettingChangedById } });
		mock.module('../../../../server/settings', { exports: { settings: { watch: sinon.stub(), onReady: sinon.stub() } } });
		({ startLicense } = await import('./startup'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Settings', { updateValueById: sinon.stub().resolves({ modifiedCount: 1 }) });
	});

	it('notifies Enterprise_License and Enterprise_License_Status when the license is removed', async () => {
		void startLicense();
		await License.onRemoveLicense.firstCall.args[0]();

		expect(notifyOnSettingChangedById.args.map(([id]) => id)).to.deep.equal(['Enterprise_License', 'Enterprise_License_Status']);
	});
});
