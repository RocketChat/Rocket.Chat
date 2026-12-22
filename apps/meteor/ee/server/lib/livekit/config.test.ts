import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';

let values: Record<string, unknown> = {};
let modules: string[] = [];

let getLiveKitConfig: typeof import('./config').getLiveKitConfig;
let isLiveKitFullyConfigured: typeof import('./config').isLiveKitFullyConfigured;
let isLiveKitLicensed: typeof import('./config').isLiveKitLicensed;

describe('config', () => {
	before(async () => {
		mock.module('@rocket.chat/license', { exports: { License: { hasModule: (module: string) => modules.includes(module) } } });
		mock.module('../../../../server/settings', { exports: { settings: { get: (key: string) => values[key] } } });
		({ getLiveKitConfig, isLiveKitFullyConfigured, isLiveKitLicensed } = await import('./config'));
	});

	after(() => mock.restoreAll());

	describe('LiveKit configuration', () => {
		beforeEach(() => {
			values = {
				VideoConf_LiveKit_Enabled: true,
				VideoConf_LiveKit_Url: 'wss://livekit.example.com',
				VideoConf_LiveKit_Api_Key: 'key',
				VideoConf_LiveKit_Api_Secret: 'secret',
			};
		});

		it('is fully configured when enabled with a server and credentials', () => {
			expect(isLiveKitFullyConfigured()).to.be.true;
		});

		describe("the server API's address", () => {
			// What existing setups get: LiveKit serves its server API from the address browsers use.
			it('is the LiveKit URL over HTTPS when no address of its own is set', () => {
				expect(getLiveKitConfig().apiUrl).to.equal('https://livekit.example.com');
			});

			it('is the LiveKit URL over plain HTTP for a LiveKit served without TLS', () => {
				values.VideoConf_LiveKit_Url = 'ws://livekit:7880/';

				expect(getLiveKitConfig().apiUrl).to.equal('http://livekit:7880');
			});

			// In Docker, the address browsers use is often this server's own localhost.
			it('is the address set for it when there is one, whatever browsers use', () => {
				values.VideoConf_LiveKit_Api_Url = ' http://livekit:7880/ ';

				expect(getLiveKitConfig()).to.deep.include({ url: 'wss://livekit.example.com', apiUrl: 'http://livekit:7880' });
			});
		});

		it('ignores the whitespace around a pasted value', () => {
			values.VideoConf_LiveKit_Url = '  wss://livekit.example.com\n';

			expect(getLiveKitConfig().url).to.equal('wss://livekit.example.com');
		});

		['VideoConf_LiveKit_Url', 'VideoConf_LiveKit_Api_Key', 'VideoConf_LiveKit_Api_Secret'].forEach((key) => {
			it(`is not configured while ${key} holds only whitespace`, () => {
				values[key] = '   ';

				expect(isLiveKitFullyConfigured()).to.be.false;
			});
		});

		it('is not configured while disabled, even with a server and credentials', () => {
			values.VideoConf_LiveKit_Enabled = false;

			expect(isLiveKitFullyConfigured()).to.be.false;
		});

		it('uses the configured token lifetime', () => {
			values.VideoConf_LiveKit_Token_TTL = 2;

			expect(getLiveKitConfig().tokenTtlHours).to.equal(2);
		});

		[undefined, 0, -1].forEach((ttl) => {
			it(`falls back to a 6 hour token lifetime when it is ${ttl}`, () => {
				values.VideoConf_LiveKit_Token_TTL = ttl;

				expect(getLiveKitConfig().tokenTtlHours).to.equal(6);
			});
		});
	});

	describe('LiveKit licensing', () => {
		it('is licensed by the video-conference-native module', () => {
			modules = ['videoconference-enterprise', 'video-conference-native'];

			expect(isLiveKitLicensed()).to.be.true;
		});

		it('is not licensed by the rest of video conferencing alone', () => {
			modules = ['videoconference-enterprise'];

			expect(isLiveKitLicensed()).to.be.false;
		});
	});
});
