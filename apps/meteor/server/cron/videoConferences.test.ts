import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { VideoConferenceStatus } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const HOUR_IN_MS = 60 * 60 * 1000;

let settingValues: Record<string, unknown> = {};

const VideoConfMock = {
	setStatus: sinon.stub<[string, VideoConferenceStatus], Promise<void>>().resolves(),
};

const makeCursor = (callIds: string[]) => ({
	map: <T>(fn: (doc: { _id: string }) => T) => ({
		toArray: async () => callIds.map((_id) => fn({ _id })),
	}),
});

const VideoConferenceModelMock = {
	findAllLongRunning: sinon.stub<[Date], Promise<ReturnType<typeof makeCursor>>>(),
};

let DEFAULT_VIDEO_CONFERENCE_TTL_HOURS: typeof import('./videoConferences').DEFAULT_VIDEO_CONFERENCE_TTL_HOURS;
let getVideoConferenceTtlMs: typeof import('./videoConferences').getVideoConferenceTtlMs;
let runVideoConferences: typeof import('./videoConferences').runVideoConferences;

describe('videoConferences cron', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', {
			exports: {
				VideoConf: VideoConfMock,
			},
		});
		mock.module('@rocket.chat/cron', {
			exports: {
				cronJobs: { add: sinon.stub().resolves() },
			},
		});
		mock.module('../settings', {
			exports: {
				settings: {
					get: (key: string) => settingValues[key],
				},
			},
		});
		({ DEFAULT_VIDEO_CONFERENCE_TTL_HOURS, getVideoConferenceTtlMs, runVideoConferences } = await import('./videoConferences'));
		mockModel('VideoConference', VideoConferenceModelMock);
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		settingValues = {};
		VideoConfMock.setStatus.resetHistory();
		VideoConferenceModelMock.findAllLongRunning.resetHistory();
		VideoConferenceModelMock.findAllLongRunning.resolves(makeCursor([]));
	});

	describe('getVideoConferenceTtlMs', () => {
		it('defaults to 24 hours', () => {
			expect(DEFAULT_VIDEO_CONFERENCE_TTL_HOURS).to.equal(24);
		});

		it('returns the configured positive duration in milliseconds', () => {
			settingValues.VideoConf_Call_Expiration_Hours = 72;

			expect(getVideoConferenceTtlMs()).to.equal(72 * HOUR_IN_MS);
		});

		it('returns undefined when set to 0 so automatic expiration can be disabled', () => {
			settingValues.VideoConf_Call_Expiration_Hours = 0;

			expect(getVideoConferenceTtlMs()).to.be.undefined;
		});

		[undefined, -1, -24, Number.NaN, Number.POSITIVE_INFINITY, '72'].forEach((value) => {
			it(`falls back to 24 hours when the setting is ${String(value)}`, () => {
				settingValues.VideoConf_Call_Expiration_Hours = value;

				expect(getVideoConferenceTtlMs()).to.equal(24 * HOUR_IN_MS);
			});
		});
	});

	describe('runVideoConferences', () => {
		const now = new Date('2026-12-28T12:00:00.000Z');

		it('expires calls older than the configured duration', async () => {
			settingValues.VideoConf_Call_Expiration_Hours = 72;
			VideoConferenceModelMock.findAllLongRunning.resolves(makeCursor(['call-1', 'call-2']));

			await runVideoConferences(now);

			sinon.assert.calledOnceWithExactly(VideoConferenceModelMock.findAllLongRunning, new Date(now.valueOf() - 72 * HOUR_IN_MS));
			sinon.assert.calledTwice(VideoConfMock.setStatus);
			sinon.assert.calledWithExactly(VideoConfMock.setStatus.firstCall, 'call-1', VideoConferenceStatus.EXPIRED);
			sinon.assert.calledWithExactly(VideoConfMock.setStatus.secondCall, 'call-2', VideoConferenceStatus.EXPIRED);
		});

		it('falls back to 24 hours when the setting is missing', async () => {
			await runVideoConferences(now);

			sinon.assert.calledOnceWithExactly(
				VideoConferenceModelMock.findAllLongRunning,
				new Date(now.valueOf() - 24 * HOUR_IN_MS),
			);
		});

		it('does not query or expire calls when set to 0', async () => {
			settingValues.VideoConf_Call_Expiration_Hours = 0;

			await runVideoConferences(now);

			expect(VideoConferenceModelMock.findAllLongRunning.called).to.be.false;
			expect(VideoConfMock.setStatus.called).to.be.false;
		});

		it('skips expiration when the computed cutoff overflows Date bounds', async () => {
			settingValues.VideoConf_Call_Expiration_Hours = 1e15;

			await runVideoConferences(now);

			expect(VideoConferenceModelMock.findAllLongRunning.called).to.be.false;
			expect(VideoConfMock.setStatus.called).to.be.false;
		});
	});
});
