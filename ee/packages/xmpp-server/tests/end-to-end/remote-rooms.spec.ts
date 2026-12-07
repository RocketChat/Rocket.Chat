import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { xml } from '@xmpp/client';

import { config, federationPolling, uniqueSuffix } from './helper/config';
import {
	assertDomainAllowed,
	createLocalUser,
	deleteRoomOnCleanup,
	listMemberUsernames,
	overrideSetting,
	teardown,
} from './helper/rocketchat';
import type { LocalUser, RocketChat } from './helper/rocketchat';
import { NS } from './helper/stanza';
import { assertFederationReachable, registerXmppUser, setupSuite } from './helper/suite';
import type { XmppUser } from './helper/xmpp-client';
import { api } from '../../../../../apps/meteor/tests/data/api-data';
import { retry } from '../../../../../apps/meteor/tests/data/retry';

type Endpoint = Parameters<typeof api>[0];

const NS_SEARCH = 'jabber:iq:search';

/** Calls one of the remote rooms and people endpoints as `user`, whatever it answers */
async function call(user: LocalUser, method: 'get' | 'post', path: string, params: Record<string, unknown>) {
	const request = user.config.request[method](api(path as Endpoint)).set(user.config.credentials);
	const res = method === 'get' ? await request.query(params) : await request.send(params);
	return { status: res.status, body: res.body as Record<string, any> };
}

describe('XMPP federation: rooms and people on other servers (fmn-spiral-6 remote-rooms)', () => {
	let rc: RocketChat;
	let alice: XmppUser;
	let bob: LocalUser;

	before(async () => {
		rc = await setupSuite();
		await assertDomainAllowed(rc, config.xmpp.mucDomain);
		alice = await registerXmppUser(rc, 'alice');
		await assertFederationReachable(rc, alice);
		bob = await createLocalUser(rc, 'bob');
	});

	after(() => teardown(rc));

	async function openRoom(membersOnly: boolean): Promise<string> {
		const roomJid = await alice.createRoom(`xe2e-dir-${uniqueSuffix()}`, { membersOnly, archive: false });
		rc.cleanup.add(() => alice.destroyRoom(roomJid));
		return roomJid;
	}

	it('R1, R2: joins an open room by its address into a local room the user is a member of', async () => {
		const roomJid = await openRoom(false);

		const { status, body } = await call(bob, 'post', 'xmpp/rooms.join', { roomJid });

		assert.equal(status, 200, JSON.stringify(body));
		assert.equal(body.alreadyMember, false);
		deleteRoomOnCleanup(rc, body.rid);
		assert.ok((await listMemberUsernames(bob, { _id: body.rid, t: 'p' })).includes(bob.username));

		const again = await call(bob, 'post', 'xmpp/rooms.join', { roomJid });
		assert.equal(again.body.alreadyMember, true);
		assert.equal(again.body.rid, body.rid);
	});

	it('R3: answers a refused join with the reason and leaves no local room behind', async () => {
		const roomJid = await openRoom(true);

		const { status, body } = await call(bob, 'post', 'xmpp/rooms.join', { roomJid });

		assert.equal(status, 400);
		assert.equal(body.error, 'error-xmpp-remote-refused-registration-required');
		const browse = await call(bob, 'get', 'xmpp/rooms.browse', { service: config.xmpp.mucDomain });
		assert.equal(browse.body.rooms?.find((room: { jid: string }) => room.jid === roomJid)?.joined, undefined);
	});

	it('R1: refuses an address on its own server without asking anyone', async () => {
		const { status, body } = await call(bob, 'post', 'xmpp/rooms.join', { roomJid: `anything@${rc.mucDomain}` });

		assert.equal(status, 400);
		assert.equal(body.error, 'error-xmpp-remote-own-domain');
	});

	it("R4, R5: lists the rooms of the other server's conference service, marking those the user is in", async () => {
		const joinedJid = await openRoom(false);
		const otherJid = await openRoom(false);
		const joined = await call(bob, 'post', 'xmpp/rooms.join', { roomJid: joinedJid });
		deleteRoomOnCleanup(rc, joined.body.rid);

		const { status, body } = await call(bob, 'get', 'xmpp/rooms.browse', { service: config.xmpp.domain });

		assert.equal(status, 200, JSON.stringify(body));
		assert.equal(body.service, config.xmpp.mucDomain);
		const byJid = new Map<string, { joined?: { rid: string } }>(body.rooms.map((room: { jid: string }) => [room.jid, room]));
		assert.equal(byJid.get(joinedJid)?.joined?.rid, joined.body.rid);
		assert.ok(byJid.has(otherJid));
		assert.equal(byJid.get(otherJid)?.joined, undefined);
	});

	it('R7: answers a search of its users from the other server while user search is on, never with an e-mail address', async () => {
		await overrideSetting(rc, 'XMPP_Server_User_Search', true);

		// The XMPP service learns of a setting change through an event, so the first searches may still be refused
		await retry(
			'user search to be on',
			async () => {
				const form = await alice.iq('get', rc.domain, xml('query', { xmlns: NS_SEARCH }));
				assert.ok(form.getChild('query', NS_SEARCH)?.getChild('x', NS.dataForms));
			},
			federationPolling,
		);

		const result = await alice.iq('set', rc.domain, xml('query', { xmlns: NS_SEARCH }, xml('nick', {}, bob.username)));
		const items = result.getChild('query', NS_SEARCH)?.getChildren('item') ?? [];
		assert.deepEqual(
			items.map((item) => item.attrs.jid),
			[bob.jid],
		);
		assert.equal(items[0].getChild('email'), undefined);
	});

	it('R7: is not a search service while user search is off', async () => {
		await overrideSetting(rc, 'XMPP_Server_User_Search', false);

		await retry(
			'user search to be off',
			() => assert.rejects(alice.iq('get', rc.domain, xml('query', { xmlns: NS_SEARCH })), { condition: 'service-unavailable' }),
			federationPolling,
		);
	});
});
