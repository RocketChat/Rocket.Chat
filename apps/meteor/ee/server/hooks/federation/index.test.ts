import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { LocalBroker, ServiceClass, api } from '@rocket.chat/core-services';
import type { IUser } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

const unbanUser = sinon.stub();

class FederationDouble extends ServiceClass {
	protected name = 'federation-matrix';

	async unbanUser(...args: unknown[]) {
		return unbanUser(...args);
	}
}

const service = new FederationDouble();
const room = { _id: 'room', t: 'p', federated: true, federation: { version: 1, mrid: '!room:remote.test', origin: 'remote.test' } };
const unbannedUser = { _id: 'alice', username: 'alice' } as IUser;

// `require` shares one copy of the callback between the hooks and this file; `import` in a test file loads its own.
// oxlint-disable-next-line @typescript-eslint/no-require-imports
const loadHooks = () => require('./index');
// oxlint-disable-next-line @typescript-eslint/no-require-imports
const loadCallback = () => require('../../../../server/lib/callbacks/afterUnbanFromRoomCallback');

let afterUnban: ReturnType<typeof loadCallback>['afterUnbanFromRoomCallback'];

describe('federation hooks after an unban', () => {
	before(() => {
		mock.module('@rocket.chat/federation-matrix', {
			exports: { isReservedByExclusiveBridge: () => false, validateFederatedUsername: () => true },
		});
		mock.module('../../../../server/lib/notifyListener', {
			exports: { notifyOnRoomChangedById: () => undefined, notifyOnSubscriptionChanged: () => undefined },
		});
		mock.module('../../../../server/services/federation/utils', { exports: { throwIfFederationNotEnabled: () => undefined } });
		api.setBroker(new LocalBroker());
		api.registerService(service);
		loadHooks();
		({ afterUnbanFromRoomCallback: afterUnban } = loadCallback());
	});

	after(async () => {
		mock.restoreAll();
		await api.destroyService(service);
	});

	beforeEach(() => unbanUser.reset());

	it('should send the unban made by a local user to the Matrix room', async () => {
		await afterUnban.run({ unbannedUser, userWhoUnbanned: { _id: 'admin', username: 'admin' } as IUser }, room as any);
		expect(unbanUser.calledOnce).to.be.true;
	});

	it('should not send back the unban that came from the Matrix room', async () => {
		const moderator = {
			_id: 'mod',
			username: '@mod:remote.test',
			federated: true,
			federation: { version: 1, mui: '@mod:remote.test', origin: 'remote.test' },
		};
		await afterUnban.run({ unbannedUser, userWhoUnbanned: moderator as unknown as IUser }, room as any);
		expect(unbanUser.called).to.be.false;
	});
});
