import { before, describe, it } from 'node:test';

import type { ILivechatVideoConference } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeOmnichannelRoom, createFakeUser } from '../../../tests/mocks/data';
import {
	appManagedCalls,
	appsWithProviderManager,
	availableProviders,
	buildDirectCall,
	buildMember,
	cloneFixture,
	createService,
} from './testHarness';

const { calleeId: _calleeId, ...directCall } = buildDirectCall([buildMember({ _id: 'agent' })], {
	createdBy: { _id: 'agent', username: 'agent.user', name: 'Agent' },
});
const fixture: ILivechatVideoConference = { ...directCall, type: 'livechat' };

const providerManager = {
	onNewVideoConference: sinon.stub().resolves(),
	generateUrl: sinon.stub().resolves('https://meet.example.com/call1'),
	customizeUrl: sinon.stub().callsFake(async (_provider: string, { url }: { url: string }) => `${url}?guest=1`),
};

const sendMessageStub = sinon.stub().resolves({ _id: 'msg1' });

const joinUrlsIn = (blocks: { elements?: { url?: string }[] }[]) => blocks.flatMap(({ elements = [] }) => elements.map(({ url }) => url));

describe('VideoConfService: a call started in an omnichannel room', () => {
	let service: any;

	before(() => {
		const VideoConfService = createService({
			models: {
				Rooms: { findOneById: sinon.stub().resolves(createFakeOmnichannelRoom({ _id: 'room1', fname: 'Visitor' })) },
				Users: { findOneById: sinon.stub().resolves(createFakeUser({ _id: 'agent', username: 'agent.user', name: 'Agent' })) },
				Subscriptions: { findOneByRoomIdAndUserId: sinon.stub().resolves(null) },
				VideoConference: {
					createLivechat: sinon.stub().resolves('call1'),
					findOneById: sinon.stub().callsFake(async () => cloneFixture(fixture)),
					setUrlById: sinon.stub().resolves(),
					setMessageById: sinon.stub().resolves(),
				},
			},
			overrides: {
				'@rocket.chat/apps': appsWithProviderManager(providerManager),
				'../../lib/videoConfProviders': availableProviders,
				'../../lib/videoConfTypes': appManagedCalls,
				'../../lib/messages/sendMessage': { sendMessage: sendMessageStub },
			},
		});
		service = new VideoConfService();
	});

	it('is a livechat call whose message in the room carries the join URL', async () => {
		const result = await service.create({ type: 'livechat', rid: 'room1', createdBy: 'agent', providerName: 'test' });

		expect(result).to.deep.equal({ type: 'livechat', callId: 'call1' });
		expect(sendMessageStub.calledOnce).to.be.true;
		expect(joinUrlsIn(sendMessageStub.firstCall.args[1].blocks)).to.deep.equal(['https://meet.example.com/call1?guest=1']);
	});
});
