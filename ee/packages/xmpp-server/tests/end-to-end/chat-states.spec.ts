import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, before, describe, it } from 'node:test';

import type { IRoom } from '@rocket.chat/core-typings';
import { xml } from '@xmpp/client';

import { config, federationPolling, uniqueSuffix } from './helper/config';
import { capsOf, chatStateOf, isChat, isChatState, isGroupchat, isOccupantPresence, isPresenceFrom } from './helper/predicates';
import {
	assertDomainAllowed,
	connectSession,
	createDirectMessage,
	createHostedRoom,
	createLocalUser,
	deleteRoomOnCleanup,
	findRoomByName,
	overrideSetting,
	reportTyping,
	sendMessage,
	setStatus,
	teardown,
	waitForDirectMessageWith,
	waitForMessage,
} from './helper/rocketchat';
import type { LocalUser, RocketChat } from './helper/rocketchat';
import { NS } from './helper/stanza';
import type { Stanza } from './helper/stanza';
import { assertFederationReachable, registerXmppUser, setupSuite } from './helper/suite';
import type { XmppUser } from './helper/xmpp-client';
import { retry } from '../../../../../apps/meteor/tests/data/retry';

/** The XEP-0115 §5.1 verification string of a disco#info answer, computed apart from `src/xml/caps.ts`. */
function verificationStringOf(query: Stanza): string {
	const identities = query
		.getChildren('identity')
		.map(({ attrs }: Stanza) => `${attrs.category}/${attrs.type}/${attrs['xml:lang'] ?? ''}/${attrs.name ?? ''}`)
		.sort();
	const features = query
		.getChildren('feature')
		.map(({ attrs }: Stanza) => attrs.var as string)
		.sort();
	return createHash('sha1')
		.update([...identities, ...features].map((item) => `${item}<`).join(''))
		.digest('base64');
}

/** The channel Rocket.Chat mirrors a remote room into, named as remote-muc R1 says. */
function mirroredRoomNameOf(roomJid: string): string {
	const hash = createHash('sha256').update(roomJid).digest('hex').slice(0, 8);
	return `${roomJid.replace(/[^0-9a-zA-Z-_.]/g, '_')}-${hash}`;
}

describe('XMPP federation: chat states', () => {
	let rc: RocketChat;
	let alice: XmppUser;
	let local: LocalUser;
	let dm: IRoom;

	const isComposing = (from: string) => isChatState({ from, state: 'composing' });
	const isPaused = (from: string) => isChatState({ from, state: 'paused' });

	before(async () => {
		rc = await setupSuite();
		alice = await registerXmppUser(rc, 'alice');
		await assertFederationReachable(rc, alice);
		local = await createLocalUser(rc, 'typing');

		// A message without a chat state that answers none stops nothing (R8)
		const hello = `hello ${uniqueSuffix()}`;
		await alice.sendChat(local.jid, hello);
		dm = await waitForDirectMessageWith(rc, local, alice.bareJid);
		await waitForMessage(local, dm, hello);
	});

	after(() => teardown(rc));

	describe('direct messages', () => {
		it('sends composing when a local user starts typing in a DM (R1)', async () => {
			const after = alice.cursor();
			await reportTyping(rc, local, dm._id, true);
			await reportTyping(rc, local, dm._id, true);
			await alice.expectOnce(isComposing(local.jid), 'composing from the Rocket.Chat user', { after });

			await reportTyping(rc, local, dm._id, false);
			await alice.waitFor(isPaused(local.jid), 'paused from the Rocket.Chat user', { after });
		});

		it('sends paused when the local user stops typing (R16)', async () => {
			const typed = alice.cursor();
			await reportTyping(rc, local, dm._id, true);
			await alice.waitFor(isComposing(local.jid), 'composing from the Rocket.Chat user', { after: typed });

			const stopped = alice.cursor();
			await reportTyping(rc, local, dm._id, false);
			await alice.waitFor(isPaused(local.jid), 'paused from the Rocket.Chat user', { after: stopped });
		});

		it('sends composing in a new DM before any message (R1)', async () => {
			const bob = await registerXmppUser(rc, 'bob');
			const room = await createDirectMessage(rc, local, bob.bareJid);

			await reportTyping(rc, local, room._id, true);
			await bob.waitFor(isComposing(local.jid), 'composing before any message');
			assert.equal(bob.received((stanza) => isChat({ from: local.jid })(stanza) && stanza.getChild('body') !== undefined).length, 0);

			await reportTyping(rc, local, room._id, false);
			await bob.waitFor(isPaused(local.jid), 'paused before any message');
		});

		it('carries active on a message sent from Rocket.Chat (R2)', async () => {
			const text = `active ${uniqueSuffix()}`;
			await sendMessage(local, dm._id, text);

			const received = await alice.waitFor(isChat({ from: local.jid, body: text }), 'the DM from Rocket.Chat');
			assert.equal(chatStateOf(received), 'active');
		});

		it('stops sending chat states to a contact who replies without them (R8)', async () => {
			const dave = await registerXmppUser(rc, 'dave');
			const hello = `hello ${uniqueSuffix()}`;
			await dave.sendChat(local.jid, hello);
			const room = await waitForDirectMessageWith(rc, local, dave.bareJid);
			await waitForMessage(local, room, hello);

			// The reply only counts as one once a chat state went out before it
			const typed = dave.cursor();
			await reportTyping(rc, local, room._id, true);
			await dave.waitFor(isComposing(local.jid), 'composing before the reply', { after: typed });
			await reportTyping(rc, local, room._id, false);
			await dave.waitFor(isPaused(local.jid), 'paused before the reply', { after: typed });

			const reply = `reply without chat states ${uniqueSuffix()}`;
			await dave.sendChat(local.jid, reply);
			await waitForMessage(local, room, reply);

			const stopped = dave.cursor();
			const text = `after the stop ${uniqueSuffix()}`;
			await reportTyping(rc, local, room._id, true);
			await sendMessage(local, room._id, text);
			const message = await dave.waitFor(isChat({ from: local.jid, body: text }), 'the message after the stop', { after: stopped });
			assert.equal(chatStateOf(message), undefined);
			await dave.expectNone(isChatState({ from: local.jid }), 'a chat state after the stop', { after: stopped });
			await reportTyping(rc, local, room._id, false);

			// A chat state from the contact lifts the stop
			await dave.sendChatState(local.jid, 'active');
			const resumed = dave.cursor();
			await retry(
				'chat states to the contact to resume',
				async () => {
					await reportTyping(rc, local, room._id, true);
					await dave.waitFor(isComposing(local.jid), 'composing after the stop is lifted', { after: resumed, timeoutMs: 1000 });
				},
				federationPolling,
			);
			await reportTyping(rc, local, room._id, false);
		});
	});

	describe('discovery', () => {
		it("answers disco#info on a local user's JID with chatstates to their DM partner (R6)", async () => {
			const query = (await alice.discoInfo(local.jid)).getChild('query', NS.discoInfo);
			const identity = query?.getChild('identity');
			assert.equal(identity?.attrs.category, 'account');
			assert.equal(identity?.attrs.type, 'registered');

			const features = query?.getChildren('feature').map((feature: Stanza) => feature.attrs.var) ?? [];
			for (const feature of [NS.discoInfo, NS.caps, NS.chatStates]) {
				assert.ok(features.includes(feature), `missing ${feature} in ${features.join(', ')}`);
			}
		});

		it('carries caps whose ver matches the disco#info of its node (R13, R14)', async () => {
			await overrideSetting(rc, 'XMPP_Server_Presence_Enabled', true);
			await connectSession(rc, local);

			// The XMPP server only relays the user's presence along a subscription, which only a DM partner gets
			const subscribed = alice.cursor();
			await alice.sendPresence({ to: local.jid, type: 'subscribe' });
			await alice.waitFor(
				(stanza) => isPresenceFrom(local.jid)(stanza) && stanza.attrs.type === 'subscribed',
				'the subscription approval',
				{ after: subscribed },
			);

			const changed = alice.cursor();
			await setStatus(local, 'away');
			const presence = await alice.waitFor(
				(stanza) => isPresenceFrom(local.jid)(stanza) && stanza.getChildText('show') === 'away',
				'presence show=away',
				{ after: changed },
			);
			const caps = capsOf(presence);
			assert.ok(caps, `no caps on ${presence.toString()}`);
			assert.equal(caps.hash, 'sha-1');
			assert.equal(caps.node, 'https://rocket.chat');

			const node = `${caps.node}#${caps.ver}`;
			const answer = await alice.iq('get', local.jid, xml('query', { xmlns: NS.discoInfo, node }));
			const query = answer.getChild('query', NS.discoInfo);
			assert.ok(query, `no disco#info in ${answer.toString()}`);
			assert.equal(query.attrs.node, node);
			assert.equal(verificationStringOf(query), caps.ver);
		});
	});

	describe('rooms', () => {
		/** A channel the local user hosts, which alice has joined. */
		const joinHostedRoom = async (label: string): Promise<{ room: IRoom; muc: string }> => {
			const room = await createHostedRoom(rc, local, { type: 'c', name: `xe2e-${label}-${uniqueSuffix()}` });
			const { xmppFederation } = room;
			assert.ok(xmppFederation?.role === 'host-muc' && xmppFederation.muc, 'expected a hosted room');
			await alice.joinRoom(xmppFederation.muc);
			return { room, muc: xmppFederation.muc };
		};

		it("sends a local member's typing to the hosted room's XMPP occupants (R7)", async () => {
			const { room, muc } = await joinHostedRoom('typing');

			const after = alice.cursor();
			await reportTyping(rc, local, room._id, true);
			await alice.waitFor(isComposing(`${muc}/${local.username}`), 'composing from the member', { after });
			await reportTyping(rc, local, room._id, false);
			await alice.waitFor(isPaused(`${muc}/${local.username}`), 'paused from the member', { after });
		});

		it("carries active on a member's message to the hosted room (R11)", async () => {
			const { room, muc } = await joinHostedRoom('active');

			const text = `active in the room ${uniqueSuffix()}`;
			await sendMessage(local, room._id, text);
			const received = await alice.waitFor(isGroupchat({ roomJid: muc, nick: local.username, body: text }), 'the member message');
			assert.equal(chatStateOf(received), 'active');
		});

		it("sends a local member's typing to the remote room from their session (R7)", async () => {
			// Rooms live on their own domain, which the allow list must name separately
			await assertDomainAllowed(rc, config.xmpp.mucDomain);
			const roomJid = await alice.createRoom(`xe2e-typing-${uniqueSuffix()}`);
			rc.cleanup.add(() => alice.destroyRoom(roomJid));

			const joined = alice.cursor();
			await alice.grantMembership(roomJid, local.jid);
			await alice.invite(roomJid, local.jid);
			await alice.waitFor(isOccupantPresence(roomJid, local.username), `${local.username} to join ${roomJid}`, { after: joined });

			let mirror: IRoom | undefined;
			await retry(
				`Rocket.Chat to mirror ${roomJid}`,
				async () => {
					mirror = await findRoomByName(local.config, mirroredRoomNameOf(roomJid));
					assert.ok(mirror, `no mirror of ${roomJid} yet`);
				},
				federationPolling,
			);
			const { _id: mirrorId } = mirror as IRoom;
			deleteRoomOnCleanup(rc, mirrorId);

			const after = alice.cursor();
			await reportTyping(rc, local, mirrorId, true);
			await alice.waitFor(isComposing(`${roomJid}/${local.username}`), 'composing from the member session', { after });
			await reportTyping(rc, local, mirrorId, false);
			await alice.waitFor(isPaused(`${roomJid}/${local.username}`), 'paused from the member session', { after });
		});
	});
});
