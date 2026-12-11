import { before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

type Route = { options: Record<string, any>; action: (this: Record<string, unknown>) => Promise<any> };

const routes: Record<string, Route> = {};
const XMPPServer = {
	joinRemoteRoomByAddress: sinon.stub(),
	browseRemoteRooms: sinon.stub(),
	remoteUserSearchForm: sinon.stub(),
	searchRemoteUsers: sinon.stub(),
};
const isXMPPServerEnabled = sinon.stub();

before(async () => {
	const register = (path: string, options: Route['options'], action: Route['action']) => {
		routes[path] = { options, action };
	};
	const chain: Record<string, unknown> = {};
	chain.get = (...args: Parameters<typeof register>) => {
		register(...args);
		return chain;
	};
	chain.post = chain.get;
	mock.module('@rocket.chat/core-services', { namedExports: { XMPPServer } });
	mock.module('../../../../server/services/federation/utils', { namedExports: { isXMPPServerEnabled } });
	mock.module('../../../../server/api/api', {
		namedExports: {
			API: {
				v1: {
					...chain,
					success: (body: unknown) => ({ statusCode: 200, body }),
					failure: (error: string, errorType: string, _stack: undefined, extra: { details: unknown }) => ({
						statusCode: 400,
						body: { success: false, error, errorType, details: extra.details },
					}),
				},
			},
		},
	});
	await import('./index');
});

const call = (path: string, params: Record<string, unknown>) =>
	routes[path].action.call({ userId: 'u1', bodyParams: params, queryParams: params });

describe('xmpp remote rooms and people endpoints (fmn-spiral-6 remote-rooms)', () => {
	beforeEach(() => {
		Object.values(XMPPServer).forEach((stub) => stub.reset());
		isXMPPServerEnabled.reset();
		isXMPPServerEnabled.returns(true);
	});

	it('R1, R4, R6: are for signed-in users under the federation licence, rate-limited', () => {
		for (const path of ['xmpp/rooms.join', 'xmpp/rooms.browse', 'xmpp/users.searchForm', 'xmpp/users.search']) {
			const { options } = routes[path];
			expect(options.authRequired, path).to.be.true;
			expect(options.license, path).to.deep.equal(['federation']);
			expect(options.rateLimiterOptions, path).to.include({ numRequestsAllowed: 30 });
		}
	});

	it('R1: refuses with federation-off while the XMPP server is off, without asking the service', async () => {
		isXMPPServerEnabled.returns(false);

		const result = await call('xmpp/rooms.join', { roomJid: 'ops@conference.remote.tld' });

		expect(result.statusCode).to.equal(400);
		expect(result.body.error).to.equal('error-xmpp-remote-federation-off');
		expect(XMPPServer.joinRemoteRoomByAddress.called).to.be.false;
	});

	it('R2: answers the local room a join made the user a member of', async () => {
		XMPPServer.joinRemoteRoomByAddress.resolves({ ok: true, rid: 'mirror', name: 'ops-remote', alreadyMember: false });

		const result = await call('xmpp/rooms.join', { roomJid: 'ops@conference.remote.tld' });

		expect(XMPPServer.joinRemoteRoomByAddress.calledWith('u1', 'ops@conference.remote.tld')).to.be.true;
		expect(result.body).to.deep.equal({ rid: 'mirror', name: 'ops-remote', alreadyMember: false });
	});

	it('R10: passes the room password a join carries, and refuses an empty one', async () => {
		XMPPServer.joinRemoteRoomByAddress.resolves({ ok: false, reason: 'wrong-password', condition: 'not-authorized' });

		const refused = await call('xmpp/rooms.join', { roomJid: 'ops@conference.remote.tld', password: '1234' });
		expect(XMPPServer.joinRemoteRoomByAddress.calledWith('u1', 'ops@conference.remote.tld', '1234')).to.be.true;
		expect(refused.body.error).to.equal('error-xmpp-remote-wrong-password');

		const empty = await call('xmpp/rooms.join', { roomJid: 'ops@conference.remote.tld', password: '' });
		expect(empty.statusCode).to.equal(400);
	});

	it("R3: answers a refused join with the room's reason as a translatable error and its condition as a detail", async () => {
		XMPPServer.joinRemoteRoomByAddress.resolves({ ok: false, reason: 'refused', condition: 'registration-required' });
		const explained = await call('xmpp/rooms.join', { roomJid: 'ops@conference.remote.tld' });
		expect(explained.body).to.include({ error: 'error-xmpp-remote-refused-registration-required' });
		expect(explained.body.details).to.deep.equal({ reason: 'refused', condition: 'registration-required' });

		XMPPServer.joinRemoteRoomByAddress.resolves({ ok: false, reason: 'refused', condition: 'undefined-condition' });
		const generic = await call('xmpp/rooms.join', { roomJid: 'ops@conference.remote.tld' });
		expect(generic.body.error).to.equal('error-xmpp-remote-refused');
	});

	it('R4: passes the address and the page asked for, and answers the page', async () => {
		XMPPServer.browseRemoteRooms.resolves({
			ok: true,
			service: 'conference.remote.tld',
			rooms: [{ jid: 'ops@conference.remote.tld' }],
			next: 'p2',
			truncated: false,
		});

		const result = await call('xmpp/rooms.browse', { service: 'remote.tld', after: 'p1' });

		expect(XMPPServer.browseRemoteRooms.calledWith('u1', 'remote.tld', 'p1')).to.be.true;
		expect(result.body).to.deep.equal({
			service: 'conference.remote.tld',
			rooms: [{ jid: 'ops@conference.remote.tld' }],
			next: 'p2',
			truncated: false,
		});
	});

	it('R6: answers the search form, and the users a search finds', async () => {
		XMPPServer.remoteUserSearchForm.resolves({
			ok: true,
			service: 'remote.tld',
			fields: [{ var: 'nick', type: 'text-single', required: false }],
		});
		XMPPServer.searchRemoteUsers.resolves({
			ok: true,
			service: 'remote.tld',
			columns: [{ var: 'nick' }],
			users: [{ jid: 'ada@remote.tld', fields: { nick: 'ada' } }],
		});

		const form = await call('xmpp/users.searchForm', { server: 'remote.tld' });
		const found = await call('xmpp/users.search', { server: 'remote.tld', fields: { nick: 'ada' } });

		expect(form.body.fields).to.have.length(1);
		expect(XMPPServer.searchRemoteUsers.calledWith('remote.tld', { nick: 'ada' })).to.be.true;
		expect(found.body.users).to.deep.equal([{ jid: 'ada@remote.tld', fields: { nick: 'ada' } }]);
	});

	it('R6: validates what it is sent', () => {
		const join = routes['xmpp/rooms.join'].options.body;
		const search = routes['xmpp/users.search'].options.body;

		expect(join({ roomJid: 'ops@conference.remote.tld' })).to.be.true;
		expect(join({})).to.be.false;
		expect(search({ server: 'remote.tld', fields: { nick: 'ada' } })).to.be.true;
		expect(search({ server: 'remote.tld', fields: { nick: 'x'.repeat(257) } })).to.be.false;
	});
});
