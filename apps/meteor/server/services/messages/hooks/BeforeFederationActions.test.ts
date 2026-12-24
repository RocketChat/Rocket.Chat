import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeRoom, createFakeUser } from '../../../../tests/mocks/data';

const settingsGet = sinon.stub();

let FederationActions: typeof import('./BeforeFederationActions').FederationActions;

describe('Messages in XMPP rooms while XMPP is off (configuration-and-lifecycle R16)', () => {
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

	it('refuses a local user while XMPP is off', () => {
		given(false);
		expect(() => FederationActions.throwIfXMPPRoomIsReadOnly(xmppRoom, createFakeUser())).to.throw('error-xmpp-federation-disabled');
	});

	it('refuses an action with no author, as reacting and deleting are', () => {
		given(false);
		expect(() => FederationActions.throwIfXMPPRoomIsReadOnly(xmppRoom)).to.throw('error-xmpp-federation-disabled');
	});

	it('accepts what a remote user sent, since the service may still deliver after XMPP goes off', () => {
		given(false);
		const remote = createFakeUser({ xmppFederation: { version: 1, jid: 'bob@xmpp.example', origin: 'xmpp.example' } });
		expect(() => FederationActions.throwIfXMPPRoomIsReadOnly(xmppRoom, remote)).to.not.throw();
	});

	it('refuses nothing while XMPP is on', () => {
		given(true);
		expect(() => FederationActions.throwIfXMPPRoomIsReadOnly(xmppRoom, createFakeUser())).to.not.throw();
	});

	it('refuses nothing in a room that is not federated over XMPP', () => {
		given(false);
		expect(() => FederationActions.throwIfXMPPRoomIsReadOnly(createFakeRoom(), createFakeUser())).to.not.throw();
	});
});
