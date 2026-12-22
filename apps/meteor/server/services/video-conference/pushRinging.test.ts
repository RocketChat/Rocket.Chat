import { after, before, beforeEach, describe, it } from 'node:test';

import type { VideoConference } from '@rocket.chat/core-typings';
import { VideoConferenceStatus } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeUser } from '../../../tests/mocks/data';
import { buildDirectCall, buildMember, cloneFixture, createService, settingValues } from './testHarness';

const fixture: VideoConference = buildDirectCall([buildMember({ _id: 'creator' })], { status: VideoConferenceStatus.CALLING });

const roomMemberIds = ['creator', 'callee'];

const pushSend = sinon.stub().resolves();

let mobileRingingOn: boolean;

describe('VideoConfService: push ringing when a direct call starts', () => {
	let service: any;

	before(() => {
		Object.assign(settingValues, { Push_enable: true, VideoConf_Mobile_Ringing: true });
		const VideoConfService = createService({
			models: {
				Users: { findOneById: sinon.stub().resolves(createFakeUser({ _id: 'callee', username: 'callee.user', name: 'Callee' })) },
				Subscriptions: {
					findByRoomIdAndNotUserId: (_rid: string, uid: string) =>
						roomMemberIds.filter((_id) => _id !== uid).map((_id) => ({ u: { _id } })),
				},
				VideoConference: {
					findOneById: sinon.stub().callsFake(async () => cloneFixture(fixture)),
					addMemberById: sinon.stub().resolves(),
					setUserJoinedById: sinon.stub().resolves(),
					setUserJoinedInOngoingCallById: sinon.stub().resolves(true),
					setStatusById: sinon.stub().resolves(),
				},
			},
			overrides: {
				'../../lib/notifications/push/push': { Push: { send: pushSend } },
				'../../lib/utils/lib/getUserPreference': { getUserPreference: async () => mobileRingingOn },
			},
		});
		service = new VideoConfService();
	});

	after(() => {
		delete settingValues.Push_enable;
		delete settingValues.VideoConf_Mobile_Ringing;
	});

	beforeEach(() => {
		mobileRingingOn = true;
		pushSend.resetHistory();
	});

	it('pushes to every room member except the caller, titled with the caller', async () => {
		await service.addUser('call1', 'callee');

		expect(pushSend.args.map(([push]) => ({ userId: push.userId, title: push.title }))).to.deep.equal([
			{ userId: 'callee', title: '@creator.user' },
		]);
	});

	it('pushes nothing to a member who turned mobile ringing off', async () => {
		mobileRingingOn = false;

		await service.addUser('call1', 'callee');

		expect(pushSend.called).to.be.false;
	});
});
