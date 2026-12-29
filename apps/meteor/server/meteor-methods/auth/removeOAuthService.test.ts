import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const removeById = sinon.stub();
const notifyOnSettingChangedById = sinon.stub();
const removeServiceIdIndex = sinon.stub();

let removeCustomOAuthSettings: typeof import('./removeOAuthService').removeCustomOAuthSettings;

describe('removeCustomOAuthSettings', () => {
	before(async () => {
		mockModel('Settings', { removeById });
		mock.module('../../lib/notifyListener', { exports: { notifyOnSettingChangedById } });
		mock.module('../../lib/oauth/removeServiceIdIndex', { exports: { removeServiceIdIndex } });
		({ removeCustomOAuthSettings } = await import('./removeOAuthService'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		removeById.reset();
		notifyOnSettingChangedById.resetHistory();
		removeServiceIdIndex.reset();
	});

	it('should remove the service id index of the removed service, under the lowercase name its users have', async () => {
		removeById.resolves({ deletedCount: 1 });

		await removeCustomOAuthSettings('Acme');

		expect(notifyOnSettingChangedById.calledWithExactly('Accounts_OAuth_Custom-Acme', 'removed')).to.be.true;
		expect(removeServiceIdIndex.calledOnceWithExactly('acme')).to.be.true;
	});

	it('should keep the index when there is no custom service with that name', async () => {
		removeById.resolves({ deletedCount: 0 });

		await removeCustomOAuthSettings('google');

		expect(removeServiceIdIndex.called).to.be.false;
	});
});
