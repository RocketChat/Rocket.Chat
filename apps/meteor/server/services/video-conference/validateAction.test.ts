import { before, beforeEach, describe, it } from 'node:test';

import type { VideoConference } from '@rocket.chat/core-typings';
import { VideoConferenceStatus } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

import { buildDirectCall, buildMember, cloneFixture, createService, resetAll } from './testHarness';

let fixture: VideoConference;

const canAccessRoomIdAsync = sinon.stub();
const broadcastStub = sinon.stub().resolves();

const notifications = () =>
	broadcastStub.args
		.filter(([channel]) => channel === 'user.video-conference')
		.map(([, payload]) => payload as { userId: string; action: string });

describe('VideoConfService.validateAction', () => {
	let service: any;

	before(() => {
		const VideoConfService = createService({
			broadcast: broadcastStub,
			models: { VideoConference: { findOneById: sinon.stub().callsFake(async () => cloneFixture(fixture)) } },
			overrides: { '../../lib/authorization/canAccessRoom': { canAccessRoomIdAsync } },
		});
		service = new VideoConfService();
	});

	beforeEach(() => {
		resetAll(canAccessRoomIdAsync, broadcastStub);
		canAccessRoomIdAsync.resolves(true);
		fixture = buildDirectCall([buildMember({ _id: 'creator' })], { status: VideoConferenceStatus.CALLING });
	});

	it('refuses an action from a user who cannot reach the room', async () => {
		canAccessRoomIdAsync.withArgs('room1', 'outsider').resolves(false);

		expect(await service.validateAction('call', 'outsider', { callId: 'call1', uid: 'creator', rid: 'room1' })).to.be.false;
	});

	it('refuses an action aimed at a user who cannot reach the room', async () => {
		canAccessRoomIdAsync.withArgs('room1', 'outsider').resolves(false);

		expect(await service.validateAction('call', 'creator', { callId: 'call1', uid: 'outsider', rid: 'room1' })).to.be.false;
	});

	it('allows an action on a call that is still ringing', async () => {
		expect(await service.validateAction('call', 'creator', { callId: 'call1', uid: 'callee', rid: 'room1' })).to.be.true;
	});

	it('answers "end" to a caller still calling about an ended call, and refuses the call', async () => {
		fixture = buildDirectCall([buildMember({ _id: 'creator' })], { status: VideoConferenceStatus.ENDED, endedAt: new Date() });

		const allowed = await service.validateAction('call', 'creator', { callId: 'call1', uid: 'callee', rid: 'room1' });

		expect(allowed).to.be.false;
		expect(notifications()).to.deep.equal([{ userId: 'creator', action: 'end', params: { rid: 'room1', uid: 'callee', callId: 'call1' } }]);
	});
});
