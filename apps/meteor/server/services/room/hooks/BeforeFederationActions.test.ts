import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeRoom } from '../../../../tests/mocks/data';

const settingsGet = sinon.stub();

let FederationActions: typeof import('./BeforeFederationActions').FederationActions;

describe('Membership, name and topic of XMPP rooms while XMPP is off (configuration-and-lifecycle R16)', () => {
	const xmppRoom = createFakeRoom({
		xmppFederation: { version: 1, role: 'host-muc', muc: 'general@conference.rc.example', origin: 'rc.example' },
	});
	const given = (enabled: boolean) => {
		settingsGet.withArgs('XMPP_Server_Enabled').returns(enabled);
		settingsGet.withArgs('XMPP_Server_Domain').returns('rc.example');
	};

	before(async () => {
		mock.module('../../../settings', { exports: { settings: { get: settingsGet } } });
		({ FederationActions } = await import('./BeforeFederationActions'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => settingsGet.reset());

	it('refuses a change while XMPP is off', () => {
		given(false);
		expect(() => FederationActions.blockIfRoomFederatedButServiceNotReady(xmppRoom)).to.throw('error-xmpp-federation-disabled');
	});

	it('refuses nothing while XMPP is on, or in a room that is not federated', () => {
		given(true);
		expect(() => FederationActions.blockIfRoomFederatedButServiceNotReady(xmppRoom)).to.not.throw();
		given(false);
		expect(() => FederationActions.blockIfRoomFederatedButServiceNotReady(createFakeRoom())).to.not.throw();
	});
});
