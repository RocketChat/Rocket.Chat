import * as assert from 'node:assert';
import { describe, it } from 'node:test';

import { VideoConferenceBuilder } from '../builders/VideoConferenceBuilder';

describe('VideoConferenceBuilder', () => {
	const data = {
		rid: 'room-id',
		createdBy: 'user-id',
		providerName: 'provider',
		title: 'Conference',
		discussionRid: 'discussion-id',
	};

	it('keeps the conference fields passed to setData', () => {
		const call = new VideoConferenceBuilder().setData(data).getVideoConference();

		assert.partialDeepStrictEqual(call, data);
	});

	it('keeps the providerData passed to setData', () => {
		const providerData = { foo: 'bar' };
		const builder = new VideoConferenceBuilder().setData({ ...data, providerData });

		assert.deepStrictEqual(builder.getProviderData(), providerData);
		assert.deepStrictEqual(builder.getVideoConference(), { ...data, providerData });
	});

	it('keeps the providerData passed to the constructor', () => {
		const providerData = { foo: 'bar' };

		assert.deepStrictEqual(new VideoConferenceBuilder({ ...data, providerData }).getProviderData(), providerData);
	});
});
