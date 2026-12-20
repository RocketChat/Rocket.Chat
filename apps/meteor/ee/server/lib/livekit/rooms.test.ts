import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

const fetch = sinon.stub();
const createLiveKitAccessToken = sinon.stub();
const apiUrl = { current: 'https://livekit.example.com' };

let deleteLiveKitRoom: typeof import('./rooms').deleteLiveKitRoom;

describe('deleteLiveKitRoom', () => {
	before(async () => {
		mock.module('@rocket.chat/server-fetch', { exports: { serverFetch: fetch } });
		mock.module('./config', { exports: { getLiveKitConfig: () => ({ url: 'wss://livekit.example.com', apiUrl: apiUrl.current }) } });
		mock.module('./token', { exports: { createLiveKitAccessToken } });
		({ deleteLiveKitRoom } = await import('./rooms'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		[fetch, createLiveKitAccessToken].forEach((stub) => stub.reset());
		apiUrl.current = 'https://livekit.example.com';
		createLiveKitAccessToken.resolves('admin-token');
		fetch.resolves({ ok: true, status: 200 });
	});

	it("asks LiveKit's room service to delete the room, with a token that may manage rooms", async () => {
		await deleteLiveKitRoom('room');

		const [target, options] = fetch.firstCall.args;
		expect(target).to.equal('https://livekit.example.com/twirp/livekit.RoomService/DeleteRoom');
		expect(options).to.deep.include({ method: 'POST', body: JSON.stringify({ room: 'room' }) });
		expect(options.headers.Authorization).to.equal('Bearer admin-token');
		expect(createLiveKitAccessToken.firstCall.args[0].grant).to.deep.equal({ roomCreate: true });
	});

	it('reaches LiveKit where this server reaches its server API, not where browsers reach it', async () => {
		apiUrl.current = 'http://livekit:7880';

		await deleteLiveKitRoom('room');

		expect(fetch.firstCall.args[0]).to.equal('http://livekit:7880/twirp/livekit.RoomService/DeleteRoom');
	});

	it('takes a room that is not open as closed', async () => {
		fetch.resolves({ ok: false, status: 404 });

		await deleteLiveKitRoom('room');
	});

	it('fails when LiveKit refuses', async () => {
		fetch.resolves({ ok: false, status: 401 });

		let failure: unknown;
		await deleteLiveKitRoom('room').catch((err) => {
			failure = err;
		});

		expect(failure).to.be.instanceOf(Error);
	});
});
