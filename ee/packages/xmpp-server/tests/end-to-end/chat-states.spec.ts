import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';

import type { IRoom } from '@rocket.chat/core-typings';
import { xml } from '@xmpp/client';

import { retry } from '../../../../../apps/meteor/tests/data/retry.js';
import { config, DUPLICATE_SETTLE_MS, federationPolling, uniqueSuffix } from './helper/config.js';
import { capsOf, chatStateOf, isChat, isChatState, isGroupchat, isOccupantPresence, isPresenceFrom } from './helper/predicates.js';
import {
	assertDomainAllowed,
	connectSession,
	createDirectMessage,
	createHostedRoom,
	createLocalUser,
	deleteRoomOnCleanup,
	findRoomByName,
	findUser,
	getSetting,
	listMessages,
	observeTyping,
	overrideSetting,
	reportTyping,
	sendMessage,
	setSetting,
	setStatus,
	shownNameOf,
	teardown,
	waitForDirectMessageWith,
	waitForMessage,
} from './helper/rocketchat.js';
import type { LocalUser, RocketChat } from './helper/rocketchat.js';
import { NS } from './helper/stanza.js';
import type { Stanza } from './helper/stanza.js';
import { assertFederationReachable, registerXmppUser, setupSuite } from './helper/suite.js';
import type { XmppUser } from './helper/xmpp-client.js';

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

/** Waits until a client watching the room would show the user named typing, or no longer typing, after the first `since` entries of the record. */
async function waitForTyping(
	record: Awaited<ReturnType<typeof observeTyping>>,
	nameOf: () => Promise<string>,
	typing: boolean,
	since: number,
): Promise<void> {
	await retry(
		`the activity stream to show ${typing ? 'typing' : 'no typing'}`,
		async () => {
			const name = await nameOf();
			const last = record()
				.slice(since)
				.filter(({ shownName }) => shownName === name)
				.at(-1);
			assert.ok(last, `nothing shown for ${name} yet`);
			assert.equal(last.activities.includes('user-typing'), typing, `${name} last shown with ${JSON.stringify(last.activities)}`);
		},
		federationPolling,
	);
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
		await overrideSetting(rc, 'XMPP_Server_Chat_States_Enabled', true);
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

		it('shows the XMPP contact typing in the DM and clears it when their message arrives (R3)', async () => {
			const typing = await observeTyping(rc, local, dm._id);
			const since = typing().length;
			const aliceShownName = () => shownNameOf(rc, alice.bareJid);

			await alice.sendChatState(local.jid, 'composing');
			await waitForTyping(typing, aliceShownName, true, since);

			const text = `typed ${uniqueSuffix()}`;
			await alice.sendChat(local.jid, text, { chatState: 'active' });
			await waitForTyping(typing, aliceShownName, false, since);
			await waitForMessage(local, dm, text);
		});

		it('stores a message carrying a chat state as text, and nothing for a chat state alone (R4)', async () => {
			const before = new Set((await listMessages(local, dm)).map(({ _id }) => _id));

			await alice.sendChatState(local.jid, 'composing');
			await alice.sendChatState(local.jid, 'paused');
			const text = `with a chat state ${uniqueSuffix()}`;
			await alice.sendChat(local.jid, text, { chatState: 'active' });
			const stored = await waitForMessage(local, dm, text);
			// Anything stored for the chat states alone, or a second copy of the message, has time to land
			await sleep(DUPLICATE_SETTLE_MS);

			const added = (await listMessages(local, dm)).filter(({ _id }) => !before.has(_id));
			assert.deepEqual(
				added.map(({ _id, msg }) => ({ _id, msg })),
				[{ _id: stored._id, msg: text }],
			);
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

		it('shows an XMPP occupant typing in the hosted channel and clears it when they leave (R9)', async () => {
			const { room, muc } = await joinHostedRoom('shown');
			const typing = await observeTyping(rc, local, room._id);
			const since = typing().length;
			// Joining renames alice's record to her nick, so it is read again on every check
			const aliceShownName = () => shownNameOf(rc, alice.bareJid);

			await alice.sendGroupchatChatState(muc, 'composing');
			await waitForTyping(typing, aliceShownName, true, since);

			await alice.leaveRoom(muc);
			await waitForTyping(typing, aliceShownName, false, since);
		});

		it("carries active on a member's message to the hosted room (R11)", async () => {
			const { room, muc } = await joinHostedRoom('active');

			const text = `active in the room ${uniqueSuffix()}`;
			await sendMessage(local, room._id, text);
			const received = await alice.waitFor(isGroupchat({ roomJid: muc, nick: local.username, body: text }), 'the member message');
			assert.equal(chatStateOf(received), 'active');
		});

		/** A semi-anonymous room alice creates on the XMPP server, which the local user joined from Rocket.Chat. */
		const joinRemoteRoom = async (label: string): Promise<{ roomJid: string; mirrorId: string }> => {
			// Rooms live on their own domain, which the allow list must name separately
			await assertDomainAllowed(rc, config.xmpp.mucDomain);
			const roomJid = await alice.createRoom(`xe2e-${label}-${uniqueSuffix()}`);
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
			return { roomJid, mirrorId };
		};

		it("sends a local member's typing to the remote room from their session (R7)", async () => {
			const { roomJid, mirrorId } = await joinRemoteRoom('typing');

			const after = alice.cursor();
			await reportTyping(rc, local, mirrorId, true);
			await alice.waitFor(isComposing(`${roomJid}/${local.username}`), 'composing from the member session', { after });
			await reportTyping(rc, local, mirrorId, false);
			await alice.waitFor(isPaused(`${roomJid}/${local.username}`), 'paused from the member session', { after });
		});

		it('shows a remote occupant typing in the mirrored channel (R10)', async () => {
			const { roomJid, mirrorId } = await joinRemoteRoom('shown');
			const typing = await observeTyping(rc, local, mirrorId);
			const since = typing().length;
			// The room hides alice's real JID from our member: she is shown as the record remote-muc R6 would create for her nick
			const perRoomUsername = `${alice.username}#${roomJid}`;
			const shownName = (await getSetting<boolean>(rc, 'UI_Use_Real_Name')) ? alice.username : perRoomUsername;
			const aliceShownName = async () => shownName;

			await alice.sendGroupchatChatState(roomJid, 'composing');
			await waitForTyping(typing, aliceShownName, true, since);
			assert.equal(await findUser(rc, perRoomUsername), undefined, 'a record was created for a chat state alone');

			await alice.sendGroupchatChatState(roomJid, 'active');
			await waitForTyping(typing, aliceShownName, false, since);
		});
	});

	describe('the setting', () => {
		/** Turns chat states on or off, and waits until the service has applied it, which disco#info on the local user's JID shows (R12). */
		const setChatStates = async (enabled: boolean): Promise<void> => {
			await setSetting(rc, 'XMPP_Server_Chat_States_Enabled', enabled);
			await retry(
				`chat states to be ${enabled ? 'on' : 'off'}`,
				async () => {
					const query = (await alice.discoInfo(local.jid)).getChild('query', NS.discoInfo);
					const features = query?.getChildren('feature').map((feature: Stanza) => feature.attrs.var) ?? [];
					assert.equal(features.includes(NS.chatStates), enabled, `features: ${features.join(', ')}`);
				},
				federationPolling,
			);
		};

		it('sends and shows no chat state while the setting is off (R12)', async () => {
			const typing = await observeTyping(rc, local, dm._id);
			const since = typing().length;
			const aliceShownName = () => shownNameOf(rc, alice.bareJid);

			await alice.sendChatState(local.jid, 'composing');
			await waitForTyping(typing, aliceShownName, true, since);

			try {
				// Turning it off clears what is shown at once
				await setChatStates(false);
				await waitForTyping(typing, aliceShownName, false, since);
				const shownWhileOff = typing().length;

				const off = alice.cursor();
				await reportTyping(rc, local, dm._id, true);
				const text = `while off ${uniqueSuffix()}`;
				await sendMessage(local, dm._id, text);
				const message = await alice.waitFor(isChat({ from: local.jid, body: text }), 'the DM while chat states are off', { after: off });
				assert.equal(chatStateOf(message), undefined);
				await reportTyping(rc, local, dm._id, false);
				await alice.expectNone(isChatState({ from: local.jid }), 'a chat state while chat states are off', { after: off });

				// The chat state alone reaches Rocket.Chat before the message, so anything shown for it is there once the message is
				await alice.sendChatState(local.jid, 'composing');
				const reply = `reply while off ${uniqueSuffix()}`;
				await alice.sendChat(local.jid, reply, { chatState: 'active' });
				await waitForMessage(local, dm, reply);
				const name = await aliceShownName();
				assert.deepEqual(
					typing()
						.slice(shownWhileOff)
						.filter(({ shownName, activities }) => shownName === name && activities.includes('user-typing')),
					[],
				);
			} finally {
				await setChatStates(true);
			}
		});

		it('sends composing at the next report of a user still typing once the setting is back on (R12)', async () => {
			const typed = alice.cursor();
			await reportTyping(rc, local, dm._id, true);
			await alice.waitFor(isComposing(local.jid), 'composing before the turn-off', { after: typed });

			try {
				await setChatStates(false);
			} finally {
				await setChatStates(true);
			}

			const on = alice.cursor();
			await reportTyping(rc, local, dm._id, true);
			await alice.waitFor(isComposing(local.jid), 'composing once chat states are back on', { after: on });
			await reportTyping(rc, local, dm._id, false);
			await alice.waitFor(isPaused(local.jid), 'paused once chat states are back on', { after: on });
		});
	});
});
