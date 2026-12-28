import { afterEach, before, describe, it } from 'node:test';

import type { VideoConference } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

import {
	appManagedCalls,
	appsWithProviderManager,
	availableProviders,
	buildGroupCall,
	buildMember,
	cloneFixture,
	createService,
	providerCapabilities,
} from './testHarness';

let fixture: VideoConference;

const providerManager = { getVideoConferenceInfo: sinon.stub().resolves([]) };

const blockText = (blocks: { text: { text: string } }[]) => blocks.map(({ text }) => text.text);

describe('VideoConfService.getInfo', () => {
	let service: any;

	before(() => {
		const VideoConfService = createService({
			models: { VideoConference: { findOneById: sinon.stub().callsFake(async () => cloneFixture(fixture)) } },
			overrides: {
				'@rocket.chat/apps': appsWithProviderManager(providerManager),
				'../../lib/videoConfProviders': availableProviders,
				'../../lib/videoConfTypes': appManagedCalls,
				'../../lib/i18n': { i18n: { t: (key: string, options?: object) => (options ? `${key} ${JSON.stringify(options)}` : key) } },
			},
		});
		service = new VideoConfService();
	});

	afterEach(() => {
		providerCapabilities.current = undefined;
	});

	it('shows the call URL of a call held at the provider', async () => {
		fixture = buildGroupCall([buildMember({ _id: 'creator' })], { url: 'https://meet.example.com/call1' });

		const blocks = await service.getInfo('call1', undefined);

		expect(blockText(blocks)).to.deep.equal(['**Video_Conference_Url**: https://meet.example.com/call1']);
	});

	it('shows how many people are in a call held in our own window', async () => {
		providerCapabilities.current = { embedded: true };
		fixture = buildGroupCall([
			buildMember({ _id: 'creator' }),
			buildMember({ _id: 'present' }),
			buildMember({ _id: 'gone', leftAt: new Date('2026-01-01T00:05:00.000Z') }),
			buildMember({ _id: 'rung', joined: false, joinedAt: undefined }),
		]);

		const blocks = await service.getInfo('call1', undefined);

		expect(blockText(blocks)).to.deep.equal(['__count__people_in_the_call {"count":2}']);
	});
});
