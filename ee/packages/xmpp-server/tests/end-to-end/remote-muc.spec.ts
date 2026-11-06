import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';

import type { IRoom } from '@rocket.chat/core-typings';

import { retry } from '../../../../../apps/meteor/tests/data/retry.js';
import { config, DUPLICATE_SETTLE_MS, federationPolling, uniqueSuffix } from './helper/config.js';
import { isGroupchat, isOccupantPresence, replacedId } from './helper/predicates.js';
import {
	assertDomainAllowed,
	anonymousOccupantUsername,
	banFromRoom,
	createHostedRoom,
	createLocalUser,
	deleteRoomOnCleanup,
	expectStoredOnce,
	findRoomByName,
	findUser,
	forgetRemoteUserOnCleanup,
	inviteToRoom,
	leaveRoom,
	listMemberUsernames,
	messagesWithText,
	sendMessage,
	teardown,
	updateMessage,
	waitForMessage,
} from './helper/rocketchat.js';
import type { LocalUser, RocketChat } from './helper/rocketchat.js';
import { assertFederationReachable, registerXmppUser, setupSuite, waitUntilHandled } from './helper/suite.js';
import type { XmppUser } from './helper/xmpp-client.js';

describe('XMPP federation: rooms hosted by the XMPP server', () => {
	let rc: RocketChat;
	let alice: XmppUser;

	before(async () => {
		rc = await setupSuite();
		// Rooms live on their own domain, which the allow list must name separately
		await assertDomainAllowed(rc, config.xmpp.mucDomain);
		alice = await registerXmppUser(rc, 'alice');
		await assertFederationReachable(rc, alice);
	});

	after(() => teardown(rc));

	/** A members-only room owned by alice; Rocket.Chat mirrors it as a channel named after its JID. */
	async function openRoom({
		archive,
		disclosesJids = false,
		nick = alice.username,
	}: {
		archive: boolean;
		disclosesJids?: boolean;
		nick?: string;
	}): Promise<{ roomJid: string; shadowName: string }> {
		const localpart = `xe2e-room-${uniqueSuffix()}`;
		const roomJid = await alice.createRoom(localpart, { membersOnly: true, archive, disclosesJids, nick });
		rc.cleanup.add(() => alice.destroyRoom(roomJid));
		forgetRemoteUserOnCleanup(rc, anonymousOccupantUsername(nick, roomJid));
		return { roomJid, shadowName: shadowNameOf(roomJid) };
	}

	function shadowNameOf(roomJid: string): string {
		const hash = createHash('sha256').update(roomJid).digest('hex').slice(0, 8);
		return `${roomJid.replace(/[^0-9a-zA-Z-_.]/g, '_')}-${hash}`;
	}

	async function inviteFromXmpp(roomJid: string, user: LocalUser): Promise<void> {
		await alice.grantMembership(roomJid, user.jid);
		await alice.invite(roomJid, user.jid);
	}

	async function addFromRocketChat(roomJid: string, inviter: LocalUser, shadow: IRoom, user: LocalUser): Promise<void> {
		// A members-only room only admits listed members, whoever brought them in
		await alice.grantMembership(roomJid, user.jid);
		await inviteToRoom(inviter, shadow, user.username);
	}

	async function waitForShadowRoom(shadowName: string, roomJid: string, invitee: LocalUser): Promise<IRoom> {
		let shadow: IRoom | undefined;
		await retry(
			`Rocket.Chat to mirror ${roomJid}`,
			async () => {
				shadow = await findRoomByName(invitee.config, shadowName);
				assert.ok(shadow, `no shadow room for ${roomJid} yet`);
			},
			federationPolling,
		);
		const room = shadow as IRoom;
		deleteRoomOnCleanup(rc, room._id);
		assert.equal(room.t, 'p');
		assert.ok(room.xmppFederation?.role === 'remote-muc', `expected a remote-muc room, got ${room.xmppFederation?.role}`);
		assert.equal(room.xmppFederation.muc, roomJid);
		assert.equal(room.fname, roomJid.replace('@', ':'));
		return room;
	}

	const waitForOccupant = (roomJid: string, user: LocalUser, after = 0) =>
		alice.waitFor(isOccupantPresence(roomJid, user.username), `${user.username} to join ${roomJid}`, { after });

	describe('membership and messages', () => {
		let a: LocalUser;
		let b: LocalUser;
		let c: LocalUser;
		let roomJid: string;
		let shadowName: string;
		let shadow: IRoom;

		before(async () => {
			[a, b, c] = [await createLocalUser(rc, 'a'), await createLocalUser(rc, 'b'), await createLocalUser(rc, 'c')];
			({ roomJid, shadowName } = await openRoom({ archive: true }));
		});

		it('mirrors the room in Rocket.Chat when a local user is invited (R1)', async () => {
			await inviteFromXmpp(roomJid, a);
			shadow = await waitForShadowRoom(shadowName, roomJid, a);
			assert.ok((await listMemberUsernames(a, shadow)).includes(a.username));
			await waitForOccupant(roomJid, a);
		});

		it('keeps the mirrored room out of reach of local users nobody added (R1)', async () => {
			assert.equal(await findRoomByName(c.config, shadowName), undefined);
		});

		it('relays messages both ways, authored per room when the room hides real JIDs (R6, R8)', async () => {
			const inbound = `hello from the room ${uniqueSuffix()}`;
			await alice.sendGroupchat(roomJid, inbound);
			const stored = await expectStoredOnce(a, shadow, inbound);
			assert.equal(stored.u.username, anonymousOccupantUsername(alice.username, roomJid));

			const outbound = `hello from rocket.chat ${uniqueSuffix()}`;
			await sendMessage(a, shadow._id, outbound);
			await alice.waitFor(isGroupchat({ roomJid, nick: a.username, body: outbound }), 'the Rocket.Chat message');
		});

		it('makes the author of a stored message a member of the mirrored room (R12)', async () => {
			assert.ok((await listMemberUsernames(a, shadow)).includes(anonymousOccupantUsername(alice.username, roomJid)));
		});

		it('applies a correction from an occupant to the stored message (message-corrections R4)', async () => {
			const id = `e2e-${uniqueSuffix()}`;
			const text = `before correction ${uniqueSuffix()}`;
			await alice.sendGroupchat(roomJid, text, { id });
			const original = await waitForMessage(a, shadow, text);

			const corrected = `after correction ${uniqueSuffix()}`;
			await alice.sendGroupchat(roomJid, corrected, { replaces: id });
			const stored = await expectStoredOnce(a, shadow, corrected);
			assert.equal(stored._id, original._id);
		});

		it('joins a member added in Rocket.Chat with their own session (R3)', async () => {
			await addFromRocketChat(roomJid, a, shadow, b);
			await waitForOccupant(roomJid, b);
		});

		it('subscribes a second local user invited from the XMPP side (R1)', async () => {
			await inviteFromXmpp(roomJid, c);
			await waitForOccupant(roomJid, c);
			await retry(
				`${c.username} to be a member of the shadow room`,
				async () => {
					assert.ok((await listMemberUsernames(a, shadow)).includes(c.username));
				},
				federationPolling,
			);
		});

		it('leaves the room when a member leaves in Rocket.Chat (R3)', async () => {
			await leaveRoom(b, shadow);
			await alice.waitFor(isOccupantPresence(roomJid, b.username, { type: 'unavailable' }), `${b.username} to leave`);
		});
	});

	// Known defect: ../../docs/specs/remote-muc.md#d2-a-member-banned-in-rocketchat-stays-in-the-remote-room
	it.skip('leaves the room for a member banned in Rocket.Chat (R3, D2)', async () => {
		const [owner, member] = [await createLocalUser(rc, 'a'), await createLocalUser(rc, 'b')];
		const { roomJid, shadowName } = await openRoom({ archive: false });
		await inviteFromXmpp(roomJid, owner);
		const shadow = await waitForShadowRoom(shadowName, roomJid, owner);
		await waitForOccupant(roomJid, owner);
		const joined = alice.cursor();
		await addFromRocketChat(roomJid, owner, shadow, member);
		await waitForOccupant(roomJid, member, joined);

		const after = alice.cursor();
		await banFromRoom(owner, shadow, member._id);
		await alice.waitFor(isOccupantPresence(roomJid, member.username, { type: 'unavailable' }), `${member.username} to leave`, { after });
	});

	describe('when invitations into a new room arrive together', () => {
		let a: LocalUser;
		let b: LocalUser;
		let roomJid: string;
		let shadowName: string;

		before(async () => {
			[a, b] = [await createLocalUser(rc, 'ta'), await createLocalUser(rc, 'tb')];
			({ roomJid, shadowName } = await openRoom({ archive: false }));
		});

		it('mirrors the room once, with every invitee a member (R1)', async () => {
			await Promise.all([inviteFromXmpp(roomJid, a), inviteFromXmpp(roomJid, b)]);
			const shadow = await waitForShadowRoom(shadowName, roomJid, a);
			await Promise.all([waitForOccupant(roomJid, a), waitForOccupant(roomJid, b)]);
			await retry(
				'both invitees to be members of the shadow room',
				async () => {
					const members = await listMemberUsernames(a, shadow);
					assert.ok(members.includes(a.username) && members.includes(b.username), `members: ${members.join(', ')}`);
				},
				federationPolling,
			);
		});
	});

	describe('in rooms that disclose real JIDs', () => {
		let a: LocalUser;
		let rooms: { roomJid: string; shadow: IRoom; nick: string }[];

		before(async () => {
			a = await createLocalUser(rc, 'a');
			rooms = [];
			for (const nick of [alice.username, `ally-${uniqueSuffix()}`]) {
				const opened = await openRoom({ archive: true, disclosesJids: true, nick });
				await inviteFromXmpp(opened.roomJid, a);
				rooms.push({ roomJid: opened.roomJid, shadow: await waitForShadowRoom(opened.shadowName, opened.roomJid, a), nick });
				await waitForOccupant(opened.roomJid, a);
			}
		});

		it("authors a message by the sender's own user, the one their JID names (R6, addressing R9)", async () => {
			const text = `from a disclosing room ${uniqueSuffix()}`;
			await alice.sendGroupchat(rooms[0].roomJid, text);
			const stored = await expectStoredOnce(a, rooms[0].shadow, text);
			assert.equal(stored.u.username, alice.bareJid);
		});

		it('keeps that one user in every room and names it by the nick last seen (R6, addressing R10)', async () => {
			const text = `under another nick ${uniqueSuffix()}`;
			await alice.sendGroupchat(rooms[1].roomJid, text);
			const stored = await expectStoredOnce(a, rooms[1].shadow, text);
			assert.equal(stored.u.username, alice.bareJid);

			const user = await findUser(rc, alice.bareJid);
			assert.equal(user.name, rooms[1].nick);
		});
	});

	describe('with several Rocket.Chat members', () => {
		let members: LocalUser[];
		let roomJid: string;
		let shadow: IRoom;

		before(async () => {
			members = [await createLocalUser(rc, 'a'), await createLocalUser(rc, 'b'), await createLocalUser(rc, 'c')];
			const opened = await openRoom({ archive: true });
			roomJid = opened.roomJid;
			await inviteFromXmpp(roomJid, members[0]);
			shadow = await waitForShadowRoom(opened.shadowName, roomJid, members[0]);
			await waitForOccupant(roomJid, members[0]);
		});

		it('does not store history again when more members join (R7, R10)', async () => {
			const early = `before the others joined ${uniqueSuffix()}`;
			await alice.sendGroupchat(roomJid, early);
			await waitForMessage(members[0], shadow, early);

			// Each new session gets the room history replayed, carrying the same stanza-id
			for (const member of members.slice(1)) {
				const after = alice.cursor();
				await addFromRocketChat(roomJid, members[0], shadow, member);
				await waitForOccupant(roomJid, member, after);
			}
			await sleep(DUPLICATE_SETTLE_MS);
			assert.equal((await messagesWithText(members[0], shadow, early)).length, 1);
		});

		it('stores a message from the room once, whatever the number of member sessions (R6, R7)', async () => {
			const text = `fan-out ${uniqueSuffix()}`;
			await alice.sendGroupchat(roomJid, text);
			await expectStoredOnce(members[0], shadow, text);
		});

		it("does not store a member's own message again when the room reflects it to the other sessions (R9)", async () => {
			const text = `reflected ${uniqueSuffix()}`;
			await sendMessage(members[0], shadow._id, text);
			await alice.waitFor(isGroupchat({ roomJid, nick: members[0].username, body: text }), 'the Rocket.Chat message');

			const stored = await expectStoredOnce(members[0], shadow, text);
			assert.equal(stored.u.username, members[0].username);
		});

		it('delivers an edit as an XEP-0308 correction and does not store it again when the room reflects it (R8, message-corrections R1, R6)', async () => {
			const original = await sendMessage(members[0], shadow._id, `before edit ${uniqueSuffix()}`);
			await alice.waitFor(isGroupchat({ roomJid, nick: members[0].username, body: original.msg }), 'the original message');

			const edited = `after edit ${uniqueSuffix()}`;
			await updateMessage(members[0], shadow._id, original._id, edited);
			const correction = await alice.expectOnce(isGroupchat({ roomJid, nick: members[0].username, body: edited }), 'the edited text');
			assert.equal(replacedId(correction), original._id);

			// The room reflects the correction to the other members' sessions, under a room-assigned id
			const stored = await expectStoredOnce(members[0], shadow, edited);
			assert.equal(stored._id, original._id);
		});
	});

	describe('with several Rocket.Chat members in a room without archive ids', () => {
		let members: LocalUser[];
		let roomJid: string;
		let shadow: IRoom;

		before(async () => {
			members = [await createLocalUser(rc, 'a'), await createLocalUser(rc, 'b')];
			const opened = await openRoom({ archive: false });
			roomJid = opened.roomJid;
			await inviteFromXmpp(roomJid, members[0]);
			shadow = await waitForShadowRoom(opened.shadowName, roomJid, members[0]);
			await waitForOccupant(roomJid, members[0]);
			const after = alice.cursor();
			await addFromRocketChat(roomJid, members[0], shadow, members[1]);
			await waitForOccupant(roomJid, members[1], after);
		});

		// Known defect: ../../docs/specs/message-deduplication.md#d3-copies-without-any-id-are-never-deduplicated
		it.skip('stores a message sent without an id once (message-deduplication D3)', async () => {
			const text = `no id ${uniqueSuffix()}`;
			await alice.sendGroupchat(roomJid, text, { id: null });
			await expectStoredOnce(members[0], shadow, text);
		});
	});

	describe('when a remote user invites into a room on our own domains', () => {
		let owner: LocalUser;
		let outsider: LocalUser;
		let banned: LocalUser;
		let hosted: IRoom;
		let unhostedRoomJid: string;

		before(async () => {
			[owner, outsider, banned] = [await createLocalUser(rc, 'ho'), await createLocalUser(rc, 'hx'), await createLocalUser(rc, 'hb')];
			// Has no part in any of the rooms it names
			const mallory = await registerXmppUser(rc, 'mallory');
			hosted = await createHostedRoom(rc, owner, { type: 'p', name: `xe2e-hosted-${uniqueSuffix()}`, members: [banned.username] });
			assert.ok(hosted.xmppFederation?.role === 'host-muc', `expected a host-muc room, got ${hosted.xmppFederation?.role}`);
			await banFromRoom(owner, hosted, banned._id);
			unhostedRoomJid = `xe2e-unhosted-${uniqueSuffix()}@${rc.mucDomain}`;

			await mallory.directInvite(hosted.xmppFederation.muc, outsider.jid);
			await mallory.directInvite(hosted.xmppFederation.muc, banned.jid);
			await mallory.directInvite(unhostedRoomJid, outsider.jid);

			// A legitimate invitation behind them on the same stream: once it has an effect, they were all decoded, and the service then finishes them
			const { roomJid, shadowName } = await openRoom({ archive: false });
			await alice.grantMembership(roomJid, outsider.jid);
			await mallory.directInvite(roomJid, outsider.jid);
			await waitForShadowRoom(shadowName, roomJid, outsider);
			await waitUntilHandled('muc.inviteReceived');
		});

		it('does not add the invitee to a private hosted room (R14)', async () => {
			assert.ok(!(await listMemberUsernames(owner, hosted)).includes(outsider.username));
		});

		it('keeps a member banned from a hosted room out (R14)', async () => {
			assert.ok(!(await listMemberUsernames(owner, hosted)).includes(banned.username));
		});

		it('mirrors no room for a JID on our MUC domain that no room has (R14)', async () => {
			assert.equal(await findRoomByName(outsider.config, shadowNameOf(unhostedRoomJid)), undefined);
		});
	});
});
