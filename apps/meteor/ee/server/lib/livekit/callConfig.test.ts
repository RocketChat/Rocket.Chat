import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const findOneById = sinon.stub();
const canAccessConference = sinon.stub();
const isLiveKitFullyConfigured = sinon.stub();
const isLiveKitLicensed = sinon.stub();
const createLiveKitAccessToken = sinon.stub();
const settingsGet = sinon.stub();
const joinRTCSession = sinon.stub();
const countByRoomIdAndUserId = sinon.stub();

let getCallConfig: typeof import('./callConfig').getCallConfig;

const user = { _id: 'uid', name: 'Real Name', username: 'user.name' } as IUser;

describe('getCallConfig', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', {
			exports: { Authorization: { canAccessConference }, FederationMatrix: { joinRTCSession } },
		});
		mock.module('@rocket.chat/federation-matrix', {
			exports: { liveKitRoomAliasFor: (mrid: string, slotId: string) => `alias(${mrid},${slotId})` },
		});
		mock.module('@rocket.chat/logger', {
			exports: {
				Logger: class {
					error = sinon.stub();
				},
			},
		});
		mock.module('./config', {
			exports: { isLiveKitFullyConfigured, isLiveKitLicensed, getLiveKitConfig: () => ({ url: 'wss://livekit.example.com' }) },
		});
		mock.module('./token', { exports: { createLiveKitAccessToken } });
		mock.module('../../../../server/settings', { exports: { settings: { get: settingsGet } } });
		({ getCallConfig } = await import('./callConfig'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('VideoConference', { findOneById });
		mockModel('Subscriptions', { countByRoomIdAndUserId });
	});

	beforeEach(() => {
		[
			findOneById,
			canAccessConference,
			isLiveKitFullyConfigured,
			isLiveKitLicensed,
			createLiveKitAccessToken,
			settingsGet,
			joinRTCSession,
			countByRoomIdAndUserId,
		].forEach((stub) => stub.reset());
		countByRoomIdAndUserId.resolves(1);
		findOneById.resolves({ _id: 'call', rid: 'rid', providerName: 'livekit' });
		canAccessConference.resolves(true);
		isLiveKitFullyConfigured.returns(true);
		isLiveKitLicensed.returns(true);
		createLiveKitAccessToken.resolves('token');
	});

	it('refuses a call that does not exist', async () => {
		findOneById.resolves(null);

		expect(await getCallConfig('call', user)).to.deep.equal({ error: 'error-videoconf-invalid-call' });
	});

	it('refuses a call that has ended, minting nothing', async () => {
		findOneById.resolves({ _id: 'call', rid: 'rid', providerName: 'livekit', endedAt: new Date() });

		expect(await getCallConfig('call', user)).to.deep.equal({ error: 'error-videoconf-invalid-call' });
		expect(createLiveKitAccessToken.called).to.be.false;
	});

	it('refuses someone who cannot access the conference', async () => {
		canAccessConference.resolves(false);

		expect(await getCallConfig('call', user)).to.deep.equal({ error: 'forbidden' });
		expect(createLiveKitAccessToken.called).to.be.false;
	});

	it('answers with the provider alone for a provider that needs no configuration, minting nothing', async () => {
		findOneById.resolves({ _id: 'call', rid: 'rid', providerName: 'jitsi' });

		expect(await getCallConfig('call', user)).to.deep.equal({ config: { providerName: 'jitsi' } });
		expect(createLiveKitAccessToken.called).to.be.false;
	});

	it('refuses a LiveKit call while the workspace is not licensed for LiveKit, minting nothing', async () => {
		isLiveKitLicensed.returns(false);

		expect(await getCallConfig('call', user)).to.deep.equal({ error: 'error-videoconf-livekit-not-licensed' });
		expect(createLiveKitAccessToken.called).to.be.false;
	});

	it('answers for another provider whatever the LiveKit license says', async () => {
		isLiveKitLicensed.returns(false);
		findOneById.resolves({ _id: 'call', rid: 'rid', providerName: 'jitsi' });

		expect(await getCallConfig('call', user)).to.deep.equal({ config: { providerName: 'jitsi' } });
	});

	it('refuses a LiveKit call while LiveKit is not configured', async () => {
		isLiveKitFullyConfigured.returns(false);

		expect(await getCallConfig('call', user)).to.deep.equal({ error: 'error-videoconf-livekit-not-configured' });
	});

	it('reports a token that could not be minted', async () => {
		createLiveKitAccessToken.rejects(new Error('boom'));

		expect(await getCallConfig('call', user)).to.deep.equal({ error: 'error-videoconf-livekit-token-failed' });
	});

	it('hands a LiveKit call its server, a token for this user and the room', async () => {
		expect(await getCallConfig('call', user)).to.deep.equal({
			config: { providerName: 'livekit', livekit: { serverUrl: 'wss://livekit.example.com', token: 'token', roomName: 'mc-call' } },
		});
		expect(createLiveKitAccessToken.firstCall.args[0]).to.deep.include({ identity: 'uid' });
		// Outside federation each call has a room of its own, so the workspace's lifetime applies.
		expect(createLiveKitAccessToken.firstCall.args[0].ttlSeconds).to.be.undefined;
	});

	it('names the participant the way the workspace names people', async () => {
		settingsGet.withArgs('UI_Use_Real_Name').returns(false);
		await getCallConfig('call', user);
		expect(createLiveKitAccessToken.lastCall.args[0].name).to.equal('user.name');

		settingsGet.withArgs('UI_Use_Real_Name').returns(true);
		await getCallConfig('call', user);
		expect(createLiveKitAccessToken.lastCall.args[0].name).to.equal('Real Name');
	});

	describe('in a federated room', () => {
		const federatedCall = { _id: 'call', rid: 'rid', providerName: 'livekit', federation: { mrid: '!room:rc1', slotId: 'm.call#ROOM' } };
		const membership = {
			serverName: 'rc1',
			transport: { type: 'livekit', serviceUrl: 'https://rc1/matrixrtc/livekit-jwt' },
			livekitIdentity: 'identity',
		};

		beforeEach(() => {
			findOneById.resolves(federatedCall);
			joinRTCSession.resolves(membership);
			settingsGet.withArgs('Federation_Service_MatrixRTC_Enabled').returns(true);
		});

		it('announces nothing and mints nothing while calls in federated rooms are off', async () => {
			settingsGet.withArgs('Federation_Service_MatrixRTC_Enabled').returns(false);

			expect(await getCallConfig('call', user)).to.deep.equal({ error: 'error-videoconf-federation-disabled' });
			expect(joinRTCSession.called).to.be.false;
			expect(createLiveKitAccessToken.called).to.be.false;
		});

		it("hands the member this server's SFU, in the session's room, publishing as their membership says", async () => {
			expect(await getCallConfig('call', user)).to.deep.equal({
				config: {
					providerName: 'livekit',
					livekit: { serverUrl: 'wss://livekit.example.com', token: 'token', roomName: 'alias(!room:rc1,m.call#ROOM)' },
					federation: { serverName: 'rc1', transport: 'https://rc1/matrixrtc/livekit-jwt', livekitIdentity: 'identity' },
				},
			});
			expect(joinRTCSession.firstCall.args).to.deep.equal([federatedCall, user]);
			expect(createLiveKitAccessToken.firstCall.args[0]).to.deep.include({ identity: 'identity', ttlSeconds: 600 });
			expect(createLiveKitAccessToken.firstCall.args[0].grant).to.deep.include({
				room: 'alias(!room:rc1,m.call#ROOM)',
				canPublish: true,
				canSubscribe: true,
				canPublishData: true,
			});
		});

		it('reports a session it could not join, minting nothing', async () => {
			joinRTCSession.rejects(new Error('federation is off'));

			expect(await getCallConfig('call', user)).to.deep.equal({ error: 'error-videoconf-federation-failed' });
			expect(createLiveKitAccessToken.called).to.be.false;
		});

		it('announces nothing and mints nothing for someone not joined to the room, even with access to the conference', async () => {
			countByRoomIdAndUserId.resolves(0);

			expect(await getCallConfig('call', user)).to.deep.equal({ error: 'error-videoconf-federation-non-member' });
			expect(countByRoomIdAndUserId.firstCall.args).to.deep.equal(['rid', 'uid']);
			expect(joinRTCSession.called).to.be.false;
			expect(createLiveKitAccessToken.called).to.be.false;
		});

		it('joins nobody to the session of a call they cannot access', async () => {
			canAccessConference.resolves(false);

			expect(await getCallConfig('call', user)).to.deep.equal({ error: 'forbidden' });
			expect(joinRTCSession.called).to.be.false;
		});

		it('reports a token that could not be minted', async () => {
			createLiveKitAccessToken.rejects(new Error('boom'));

			expect(await getCallConfig('call', user)).to.deep.equal({ error: 'error-videoconf-livekit-token-failed' });
		});
	});
});
