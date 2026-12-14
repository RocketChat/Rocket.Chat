import { after, before, describe, it } from 'node:test';

import type { Credentials } from '@rocket.chat/api-client';
import type { IRoom, IUser, IVideoConferenceRoom, VideoConference } from '@rocket.chat/core-typings';
import { VideoConferenceStatus } from '@rocket.chat/core-typings';
import { expect } from 'chai';

import { api, credentials, getCredentials, request } from '../../data/api-data';
import { withDatabase } from '../../data/database.helper';
import { closeOmnichannelRoom, createAgent, createLivechatRoom, createVisitor, makeAgentAvailable } from '../../data/livechat/rooms';
import { getSettingValueById, restorePermissionToRoles, updatePermission, updateSetting } from '../../data/permissions.helper';
import { createRoom, deleteRoom } from '../../data/rooms.helper';
import { password } from '../../data/user';
import type { TestUser } from '../../data/users.helper';
import { createUser, deleteUser, login } from '../../data/users.helper';
import { IS_EE } from '../../e2e/config/constants';

// The server never contacts the SFU on these paths, so placeholder values are enough to register the provider.
const nativeProviderSettings = {
	VideoConf_LiveKit_Enabled: true,
	VideoConf_LiveKit_Url: 'wss://livekit.invalid',
	VideoConf_LiveKit_Api_Key: 'api-key',
	VideoConf_LiveKit_Api_Secret: 'api-secret',
	VideoConf_Conference_Window_Enabled: true,
	VideoConf_Default_Provider: 'livekit',
} as const;

const run = Date.now().toString(36);

const waitForNativeProvider = async () => {
	for (let attempt = 0; attempt < 50; attempt++) {
		const res = await request.get(api('video-conference.capabilities')).set(credentials);
		if (res.body.providerName === 'livekit') {
			return;
		}
		await new Promise((resolve) => setTimeout(resolve, 100));
	}
	throw new Error('the native provider did not register');
};

const createLink = (roomId: IRoom['_id'], title: string, creds: Credentials = credentials) =>
	request.post(api('video-conference.rooms.create')).set(creds).send({ roomId, title });
const renameLink = (conferenceRoomId: string, title: string, creds: Credentials = credentials) =>
	request.post(api('video-conference.rooms.rename')).set(creds).send({ conferenceRoomId, title });
const deleteLink = (conferenceRoomId: string, creds: Credentials = credentials) =>
	request.post(api('video-conference.rooms.delete')).set(creds).send({ conferenceRoomId });
const listLinks = (roomId: IRoom['_id'], creds: Credentials = credentials) =>
	request.get(api('video-conference.rooms.list')).set(creds).query({ roomId });
const linkInfo = (url: string, creds: Credentials = credentials) =>
	request.get(api('video-conference.rooms.info')).set(creds).query({ url });
const startLink = (conferenceRoomId: string, body: Record<string, unknown> = {}, creds: Credentials = credentials) =>
	request
		.post(api('video-conference.rooms.start'))
		.set(creds)
		.send({ conferenceRoomId, ...body });
const info = (callId: string, creds: Credentials = credentials) => request.get(api('video-conference.info')).set(creds).query({ callId });
const start = (body: Record<string, unknown>, creds: Credentials = credentials) =>
	request.post(api('video-conference.start')).set(creds).send(body);

const setModerator = (roomId: IRoom['_id'], userId: IUser['_id'], moderator: boolean) =>
	request
		.post(api(moderator ? 'groups.addModerator' : 'groups.removeModerator'))
		.set(credentials)
		.send({ roomId, userId })
		.expect(200);

const createdLink = async (roomId: IRoom['_id'], title: string): Promise<IVideoConferenceRoom> => {
	const res = await createLink(roomId, title).expect(200);
	return res.body.room;
};

const startedCallId = async (roomId: IRoom['_id']): Promise<string> => {
	const res = await start({ roomId }).expect(200);
	return res.body.data.callId;
};

const startedLinkCallId = async (conferenceRoomId: string): Promise<string> => {
	const res = await startLink(conferenceRoomId).expect(200);
	return res.body.data.callId;
};

// Leaving waits a grace period before it ends a conference; the tests only need it over.
const endConference = (callId: string) =>
	withDatabase((db) =>
		db
			.collection<VideoConference>('rocketchat_video_conference')
			.updateOne({ _id: callId }, { $set: { status: VideoConferenceStatus.ENDED, endedAt: new Date() } }),
	);

const countLiveConferencesOfLink = (conferenceRoomId: string) =>
	withDatabase((db) =>
		db.collection('rocketchat_video_conference').countDocuments({
			conferenceRoomId,
			status: { $in: [VideoConferenceStatus.CALLING, VideoConferenceStatus.STARTED] },
		}),
	);

(IS_EE ? describe : describe.skip)('[Video Conference persistent links]', () => {
	let originalSettings: [string, unknown][] = [];
	let member: TestUser<IUser>;
	let stranger: TestUser<IUser>;
	let memberCredentials: Credentials;
	let strangerCredentials: Credentials;
	let groupId: IRoom['_id'];
	let otherGroupId: IRoom['_id'];
	const liveCalls: string[] = [];

	before((_t, done) => getCredentials(done));

	before(async () => {
		originalSettings = await Promise.all(
			Object.keys(nativeProviderSettings).map(async (id) => [id, await getSettingValueById(id)] as [string, unknown]),
		);
		for (const [id, value] of Object.entries(nativeProviderSettings)) {
			await updateSetting(id, value);
		}
		await waitForNativeProvider();

		member = await createUser();
		stranger = await createUser();
		memberCredentials = await login(member.username, password);
		strangerCredentials = await login(stranger.username, password);

		groupId = (await createRoom({ type: 'p', name: `pcl-${run}`, members: [member.username] })).body.group._id;
		otherGroupId = (await createRoom({ type: 'p', name: `pcl-other-${run}`, members: [member.username] })).body.group._id;
	});

	after(async () => {
		await Promise.all(liveCalls.map(endConference));
		await restorePermissionToRoles('call-management');
		await Promise.all([deleteRoom({ type: 'p', roomId: groupId }), deleteRoom({ type: 'p', roomId: otherGroupId })]);
		await Promise.all([deleteUser(member), deleteUser(stranger)]);
		for (const [id, value] of originalSettings) {
			await updateSetting(id, value as never);
		}
	});

	describe('[/video-conference.rooms.create]', () => {
		it('A1 answers the stored link', async () => {
			const res = await createLink(groupId, `${run} Planning`).expect(200);

			expect(res.body.success).to.be.true;
			expect(res.body.room).to.include({ rid: groupId, providerName: 'livekit', title: `${run} Planning` });
			expect(res.body.room.url).to.match(/^[a-z]+-[a-z]+-[a-z]+$/);
			expect(res.body.room).to.have.all.keys('_id', 'rid', 'providerName', 'title', 'url', 'createdBy', 'createdAt', '_updatedAt');
			expect(res.body.room.createdBy).to.include({ username: 'rocketchat.internal.admin.test' });
		});

		it('A2 gives two links with the same title different addresses', async () => {
			const first = await createdLink(groupId, `${run} Standup`);
			const second = await createdLink(groupId, `${run} Standup`);

			expect(first.url).to.not.equal(second.url);
		});

		it('A3 refuses an invalid body', async () => {
			for (const body of [
				{ roomId: groupId },
				{ roomId: groupId, title: '' },
				{ roomId: groupId, title: '   ' },
				{ roomId: groupId, title: 'a'.repeat(201) },
			]) {
				const invalid = await request.post(api('video-conference.rooms.create')).set(credentials).send(body).expect(400);
				expect(invalid.body.errorType).to.equal('invalid-params');
			}
		});

		it('A4 takes call-management, global or room-scoped', async () => {
			try {
				await updatePermission('call-management', ['admin']);
				await createLink(groupId, `${run} global role`).expect(200);

				await updatePermission('call-management', ['owner']);
				await createLink(groupId, `${run} owner role`).expect(200);

				await updatePermission('call-management', ['moderator']);
				await createLink(groupId, `${run} owner without call-management`).expect(403);
			} finally {
				await restorePermissionToRoles('call-management');
			}
		});

		it('A28 takes manage-conference-links: owners, moderators and admins, not a plain member', async () => {
			await createLink(groupId, `${run} member`, memberCredentials).expect(403);

			await setModerator(groupId, member._id, true);
			try {
				await createLink(groupId, `${run} moderator`, memberCredentials).expect(200);
			} finally {
				await setModerator(groupId, member._id, false);
			}
		});

		it('A33 lets anyone in a DM create, rename and delete its links, and lets manage-conference-links rename them from outside', async () => {
			const dm = (await request.post(api('im.create')).set(memberCredentials).send({ username: stranger.username }).expect(200)).body.room;
			try {
				const link = (await createLink(dm._id, `${run} Ours`, memberCredentials).expect(200)).body.room;
				await renameLink(link._id, `${run} Still ours`, strangerCredentials).expect(200);

				// The admin holds the permission but is not in the DM, so cannot start a call there.
				await createLink(dm._id, `${run} Not mine`).expect(403);
				await renameLink(link._id, `${run} Renamed by an admin`).expect(200);

				await deleteLink(link._id, strangerCredentials).expect(200);
			} finally {
				await request.post(api('im.delete')).set(credentials).send({ roomId: dm._id }).expect(200);
			}
		});

		it('A31 refuses an omnichannel room', async () => {
			const livechatEnabled = await getSettingValueById('Livechat_enabled');
			await updateSetting('Livechat_enabled', true);
			await createAgent();
			await makeAgentAvailable();
			const visitor = await createVisitor();
			const room = await createLivechatRoom(visitor.token);
			try {
				const res = await createLink(room._id, `${run} Omnichannel`).expect(400);
				expect(res.body.error).to.equal('error-video-conf-links-not-supported');
			} finally {
				await closeOmnichannelRoom(room._id);
				await updateSetting('Livechat_enabled', livechatEnabled as boolean);
			}
		});

		it('A6 refuses a room the caller may not post in', async () => {
			const readOnly = (await createRoom({ type: 'p', name: `pcl-ro-${run}`, members: [member.username], readOnly: true })).body.group;
			try {
				await createLink(readOnly._id, `${run} read only`, memberCredentials).expect(403);
			} finally {
				await deleteRoom({ type: 'p', roomId: readOnly._id });
			}
		});
	});

	describe('[/video-conference.rooms.rename]', () => {
		it('A7 renames the link and keeps its address', async () => {
			const link = await createdLink(groupId, `${run} Retro`);

			const renamed = await renameLink(link._id, `${run} Demo`).expect(200);
			expect(renamed.body.room).to.include({ _id: link._id, title: `${run} Demo`, url: link.url });

			const blank = await renameLink(link._id, '   ').expect(400);
			expect(blank.body.errorType).to.equal('invalid-params');

			const unknown = await renameLink('unknown-link', `${run} Nope`).expect(400);
			expect(unknown.body.error).to.equal('error-invalid-conference-room');

			await renameLink(link._id, `${run} Member`, memberCredentials).expect(403);
			await setModerator(groupId, member._id, true);
			try {
				await renameLink(link._id, `${run} Demo`, memberCredentials).expect(200);
			} finally {
				await setModerator(groupId, member._id, false);
			}
			const list = await listLinks(groupId).expect(200);
			expect(list.body.rooms.find(({ _id }: IVideoConferenceRoom) => _id === link._id)).to.include({ title: `${run} Demo` });
		});
	});

	describe('[/video-conference.rooms.delete]', () => {
		it('A8 removes the link', async () => {
			const link = await createdLink(groupId, `${run} Removed`);

			await deleteLink(link._id, memberCredentials).expect(403);
			await linkInfo(link.url).expect(200);

			const res = await deleteLink(link._id).expect(200);
			expect(res.body).to.deep.equal({ success: true });

			const list = await listLinks(groupId).expect(200);
			expect(list.body.rooms.map(({ _id }: IVideoConferenceRoom) => _id)).to.not.include(link._id);
			const gone = await linkInfo(link.url).expect(400);
			expect(gone.body.error).to.equal('error-invalid-conference-room');

			const unknown = await deleteLink(link._id).expect(400);
			expect(unknown.body.error).to.equal('error-invalid-conference-room');
		});
	});

	describe('[/video-conference.rooms.list]', () => {
		it('A9 lists the links oldest first, marking the live one', async () => {
			const idle = await createdLink(otherGroupId, `${run} Idle`);
			const busy = await createdLink(otherGroupId, `${run} Busy`);
			const callId = await startedLinkCallId(busy._id);
			liveCalls.push(callId);

			const res = await listLinks(otherGroupId).expect(200);

			expect(res.body.success).to.be.true;
			const ids = res.body.rooms.map(({ _id }: IVideoConferenceRoom) => _id);
			expect(ids.indexOf(idle._id)).to.be.lessThan(ids.indexOf(busy._id));
			const listed = (id: string) => res.body.rooms.find(({ _id }: IVideoConferenceRoom) => _id === id);
			expect(listed(busy._id)).to.include({ ongoingCallId: callId });
			expect(listed(idle._id)).to.not.have.property('ongoingCallId');

			const missing = await request.get(api('video-conference.rooms.list')).set(credentials).expect(400);
			expect(missing.body.errorType).to.equal('error-invalid-params');
		});
	});

	describe('access', () => {
		it('A5 refuses a non-member', async () => {
			const link = await createdLink(groupId, `${run} Private`);

			await createLink(groupId, `${run} Stranger`, strangerCredentials).expect(403);
			await renameLink(link._id, `${run} Stranger`, strangerCredentials).expect(403);
			await deleteLink(link._id, strangerCredentials).expect(403);
			await listLinks(groupId, strangerCredentials).expect(403);
			await linkInfo(link.url, strangerCredentials).expect(403);
			await startLink(link._id, {}, strangerCredentials).expect(403);
			expect(await countLiveConferencesOfLink(link._id)).to.equal(0);

			const list = await listLinks(groupId).expect(200);
			expect(list.body.rooms.find(({ _id }: IVideoConferenceRoom) => _id === link._id)).to.include({ title: link.title, url: link.url });
		});

		// Anyone may see a public channel; seeing it is not managing its links.
		it('A29 refuses a non-member of a public channel', async () => {
			const { channel } = (await createRoom({ type: 'c', name: `pcl-public-${run}` })).body;
			try {
				const link = await createdLink(channel._id, `${run} Public`);

				await createLink(channel._id, `${run} Stranger`, strangerCredentials).expect(403);
				await renameLink(link._id, `${run} Stranger`, strangerCredentials).expect(403);
				await deleteLink(link._id, strangerCredentials).expect(403);
				await linkInfo(link.url, strangerCredentials).expect(200);
			} finally {
				await deleteRoom({ type: 'c', roomId: channel._id });
			}
		});

		it('A27 refuses a caller without credentials', async () => {
			await request.post(api('video-conference.rooms.create')).send({ roomId: groupId, title: 'x' }).expect(401);
			await request.post(api('video-conference.rooms.rename')).send({ conferenceRoomId: 'x', title: 'x' }).expect(401);
			await request.post(api('video-conference.rooms.delete')).send({ conferenceRoomId: 'x' }).expect(401);
			await request.get(api('video-conference.rooms.list')).query({ roomId: groupId }).expect(401);
			await request.get(api('video-conference.rooms.info')).query({ url: 'x' }).expect(401);
			await request.post(api('video-conference.rooms.start')).send({ conferenceRoomId: 'x' }).expect(401);
		});
	});

	describe('[/video-conference.rooms.info]', () => {
		it('A10 leaves the conference endpoints as they were', async () => {
			const callId = await startedCallId(groupId);
			liveCalls.push(callId);

			const res = await info(callId).expect(200);

			expect(res.body).to.include({ _id: callId, rid: groupId });
			expect(res.body).to.have.property('capabilities');
			expect(res.body.chatAccess).to.include({ rid: groupId });
			expect(res.body).to.not.have.property('canStart');
			expect(res.body).to.not.have.property('conferenceRoomId');

			const link = await createdLink(groupId, `${run} Not a call`);
			const byAddress = await info(link.url).expect(400);
			expect(byAddress.body.error).to.equal('invalid-params');

			const withAddress = await start({ roomId: groupId, customUrl: link.url }).expect(400);
			expect(withAddress.body.errorType).to.equal('invalid-params');
		});

		it("A11 answers a link with its live conference's id", async () => {
			const link = await createdLink(groupId, `${run} Live`);
			const callId = await startedLinkCallId(link._id);
			liveCalls.push(callId);

			const res = await linkInfo(link.url).expect(200);

			expect(res.body.room).to.include({ _id: link._id, url: link.url, title: link.title, rid: groupId, ongoingCallId: callId });
			expect(res.body.canStart).to.be.true;
		});

		it('A12 answers a link with nothing live, and whether the caller may start it', async () => {
			const link = await createdLink(groupId, `${run} Later`);

			const res = await linkInfo(link.url).expect(200);

			expect(res.body).to.have.all.keys('room', 'canStart', 'success');
			expect(res.body.room).to.include({ _id: link._id, url: link.url, title: link.title, rid: groupId, providerName: 'livekit' });
			expect(res.body.room).to.not.have.property('ongoingCallId');
			expect(res.body.canStart).to.be.true;

			try {
				await updatePermission('call-management', ['admin', 'owner']);
				const memberView = await linkInfo(link.url, memberCredentials).expect(200);
				expect(memberView.body.canStart).to.be.false;
			} finally {
				await restorePermissionToRoles('call-management');
			}
		});

		it('A13 answers a renamed link at its address while its conference goes on', async () => {
			const link = await createdLink(groupId, `${run} Moving`);
			const callId = await startedLinkCallId(link._id);

			await renameLink(link._id, `${run} Moved`).expect(200);

			expect((await linkInfo(link.url).expect(200)).body.room).to.include({ _id: link._id, title: `${run} Moved`, ongoingCallId: callId });

			await endConference(callId);
			expect((await linkInfo(link.url).expect(200)).body.room).to.not.have.property('ongoingCallId');
		});

		// A link belongs to the provider it was made for; with another one active it cannot start.
		it('A30 answers a link made for another provider as not startable, and refuses to start it', async () => {
			const link = await createdLink(groupId, `${run} Elsewhere`);
			await withDatabase((db) =>
				db
					.collection<{ _id: string }>('rocketchat_video_conference_rooms')
					.updateOne({ _id: link._id }, { $set: { providerName: 'other-provider' } }),
			);

			const res = await linkInfo(link.url).expect(200);
			expect(res.body).to.include({ canStart: false, reason: 'error-video-conf-links-not-supported' });

			const started = await startLink(link._id).expect(400);
			expect(started.body.error).to.equal('error-video-conf-links-not-supported');
			expect(await countLiveConferencesOfLink(link._id)).to.equal(0);
		});

		it('A14 refuses an unknown address with 400 and a stranger with 403', async () => {
			const link = await createdLink(groupId, `${run} Hidden`);

			const unknown = await linkInfo('no-such-address').expect(400);
			expect(unknown.body.error).to.equal('error-invalid-conference-room');

			await linkInfo(link.url, strangerCredentials).expect(403);

			const missing = await request.get(api('video-conference.rooms.info')).set(credentials).expect(400);
			expect(missing.body.errorType).to.equal('error-invalid-params');
		});
	});

	describe('[/video-conference.rooms.start]', () => {
		it('A15 leaves a start without a link as it was', async () => {
			const res = await start({ roomId: groupId }).expect(200);
			liveCalls.push(res.body.data.callId);

			expect(res.body.data).to.have.all.keys('type', 'callId', 'rid', 'providerName');
			expect(res.body.data).to.include({ type: 'videoconference', rid: groupId, providerName: 'livekit' });
			const conference = (await info(res.body.data.callId).expect(200)).body;
			expect(conference).to.not.have.property('conferenceRoomId');
		});

		it("A16 A17 starts the link's conference once", async () => {
			const link = await createdLink(groupId, `${run} Kickoff`);

			const first = await startLink(link._id).expect(200);
			const { callId } = first.body.data;
			liveCalls.push(callId);

			expect(first.body.data).to.have.all.keys('type', 'callId', 'rid', 'providerName');
			expect(first.body.data).to.include({ type: 'videoconference', rid: groupId, providerName: 'livekit' });
			const conference = (await info(callId).expect(200)).body;
			expect(conference).to.include({ title: link.title, conferenceRoomId: link._id });

			const messagesAfterFirst = await withDatabase((db) =>
				db.collection('rocketchat_message').countDocuments({ rid: groupId, t: 'videoconf' }),
			);
			const second = await startLink(link._id).expect(200);
			expect(second.body.data.callId).to.equal(callId);
			const messagesAfterSecond = await withDatabase((db) =>
				db.collection('rocketchat_message').countDocuments({ rid: groupId, t: 'videoconf' }),
			);
			expect(messagesAfterSecond).to.equal(messagesAfterFirst);
			expect(conference.messages.started).to.be.a('string');
		});

		it('A18 converges concurrent starts on one conference', async () => {
			const link = await createdLink(groupId, `${run} Race`);

			const [a, b] = await Promise.all([startLink(link._id), startLink(link._id)]);

			expect(a.status).to.equal(200);
			expect(b.status).to.equal(200);
			expect(a.body.data.callId).to.equal(b.body.data.callId);
			liveCalls.push(a.body.data.callId);
			expect(await countLiveConferencesOfLink(link._id)).to.equal(1);
		});

		it('A19 refuses an unknown link and a caller without permission', async () => {
			const unknown = await startLink('no-such-link').expect(400);
			expect(unknown.body.error).to.equal('error-invalid-conference-room');

			const link = await createdLink(groupId, `${run} Guarded`);
			try {
				await updatePermission('call-management', ['admin', 'owner']);
				await startLink(link._id, {}, memberCredentials).expect(403);
			} finally {
				await restorePermissionToRoles('call-management');
			}
			expect(await countLiveConferencesOfLink(link._id)).to.equal(0);

			for (const body of [{}, { conferenceRoomId: link._id, roomId: groupId }, { conferenceRoomId: link._id, allowRinging: 'yes' }]) {
				const invalid = await request.post(api('video-conference.rooms.start')).set(credentials).send(body).expect(400);
				expect(invalid.body.errorType).to.equal('invalid-params');
			}
		});

		// The unique link index must not treat conferences without a link as clashing with each other.
		it('A20 keeps conferences without a link independent', async () => {
			const first = await startedCallId(groupId);
			const second = await startedCallId(otherGroupId);
			liveCalls.push(first, second);

			expect(first).to.not.equal(second);
		});

		it('A21 lists a conference started from a link', async () => {
			const link = await createdLink(groupId, `${run} Listed`);
			liveCalls.push(await startedLinkCallId(link._id));

			const res = await request.get(api('video-conference.list')).set(credentials).query({ roomId: groupId }).expect(200);
			expect(res.body.data.some(({ conferenceRoomId }: { conferenceRoomId?: string }) => conferenceRoomId === link._id)).to.be.true;
		});

		it('A24 A25 lets a live conference run on through a rename and a delete', async () => {
			const link = await createdLink(groupId, `${run} Ongoing`);
			const callId = await startedLinkCallId(link._id);
			liveCalls.push(callId);

			await renameLink(link._id, `${run} Ongoing renamed`).expect(200);
			let conference = (await info(callId).expect(200)).body;
			expect(conference).to.include({ status: VideoConferenceStatus.STARTED, title: link.title });

			await deleteLink(link._id).expect(200);
			conference = (await info(callId).expect(200)).body;
			expect(conference).to.include({ status: VideoConferenceStatus.STARTED, title: link.title });

			const res = await startLink(link._id).expect(400);
			expect(res.body.error).to.equal('error-invalid-conference-room');
		});
	});

	describe('housekeeping', () => {
		it("A23 follows a username change on the creator's links", async () => {
			const creator = await createUser();
			const creatorCredentials = await login(creator.username, password);
			// The creator's own private group: the admin is not a member, so every room request uses the creator.
			const room = (await createRoom({ type: 'p', name: `pcl-creator-${run}`, credentials: creatorCredentials })).body.group;
			try {
				const link = (await createLink(room._id, `${run} Mine`, creatorCredentials).expect(200)).body.room;

				const username = `${creator.username}.renamed`;
				await request.post(api('users.update')).set(credentials).send({ userId: creator._id, data: { username } }).expect(200);

				const list = await listLinks(room._id, creatorCredentials).expect(200);
				expect(list.body.rooms.find(({ _id }: IVideoConferenceRoom) => _id === link._id).createdBy).to.include({ username });
			} finally {
				await request.post(api('groups.delete')).set(creatorCredentials).send({ roomId: room._id }).expect(200);
				await deleteUser(creator);
			}
		});

		it("A32 removes the links of a deleted user's direct messages", async () => {
			const user = await createUser();
			const dm = (await request.post(api('im.create')).set(credentials).send({ username: user.username }).expect(200)).body.room;
			const link = await createdLink(dm._id, `${run} Direct`);

			await deleteUser(user);

			const stored = await withDatabase((db) =>
				db.collection<{ _id: string }>('rocketchat_video_conference_rooms').countDocuments({ _id: link._id }),
			);
			expect(stored).to.equal(0);
		});

		it("A22 removes a deleted room's links", async () => {
			const room = (await createRoom({ type: 'p', name: `pcl-deleted-${run}` })).body.group;
			const link = await createdLink(room._id, `${run} Doomed`);

			await deleteRoom({ type: 'p', roomId: room._id });

			const stored = await withDatabase((db) =>
				db.collection<{ _id: string }>('rocketchat_video_conference_rooms').countDocuments({ rid: room._id }),
			);
			expect(stored).to.equal(0);
			await linkInfo(link.url).expect(400);
		});
	});
});
