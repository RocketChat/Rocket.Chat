import { before, beforeEach, describe, it } from 'node:test';

import type { IRoom, VideoConference } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeRoom } from '../../../tests/mocks/data';
import {
	appManagedCalls,
	appsWithProviderManager,
	availableProviders,
	buildDirectCall,
	buildGroupCall,
	buildMember,
	cloneFixture,
	createService,
	providerCapabilities,
} from './testHarness';

let fixture: VideoConference;

const findRoom = sinon.stub<[string], Promise<IRoom | null>>();

const providerManager = {
	onUserJoin: sinon.stub().resolves(),
	customizeUrl: sinon.stub().callsFake(async (_provider: string, { title }: { title: string }) => title),
};

describe('VideoConfService: the title a provider gets for a call', () => {
	let service: any;

	before(() => {
		const VideoConfService = createService({
			models: {
				Rooms: { findOneById: findRoom },
				VideoConference: { findOneById: sinon.stub().callsFake(async () => cloneFixture(fixture)) },
			},
			overrides: {
				'@rocket.chat/apps': appsWithProviderManager(providerManager),
				'../../lib/videoConfProviders': availableProviders,
				'../../lib/videoConfTypes': appManagedCalls,
			},
		});
		service = new VideoConfService();
	});

	beforeEach(() => {
		providerCapabilities.current = undefined;
	});

	const joinedTitle = () => service.join(undefined, 'call1', {});

	const members = [buildMember({ _id: 'creator' })];

	it('takes the title the call was given', async () => {
		fixture = buildGroupCall(members, { title: 'Sprint planning', url: 'https://meet.example.com/call1' });
		findRoom.resolves(createFakeRoom({ _id: 'room1', t: 'c', name: 'general', fname: 'General' }));

		expect(await joinedTitle()).to.equal('Sprint planning');
	});

	it('names a direct call after the usernames in the direct message', async () => {
		fixture = buildDirectCall(members, { url: 'https://meet.example.com/call1' });
		findRoom.resolves(createFakeRoom({ _id: 'room1', t: 'd', usernames: ['creator.user', 'callee.user'] }));

		expect(await joinedTitle()).to.equal('creator.user, callee.user');
	});

	it('names an untitled call after the room', async () => {
		fixture = buildGroupCall(members, { title: undefined, url: 'https://meet.example.com/call1' });
		findRoom.resolves(createFakeRoom({ _id: 'room1', t: 'c', name: 'general', fname: 'General' }));

		expect(await joinedTitle()).to.equal('General');
	});
});
