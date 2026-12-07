import { Emitter } from '@rocket.chat/emitter';

import type { XMPPServer } from '../XMPPServer';
import type { XMPPServerEventMap } from '../events';
import { awaitRemoteJoin } from './remoteJoin';

describe('awaitRemoteJoin (fmn-spiral-6 remote-rooms R3)', () => {
	const watch = (timeoutMs = 30_000) => {
		const emitter = new Emitter<XMPPServerEventMap>();
		const offs: jest.Mock[] = [];
		const events = {
			on: (type: keyof XMPPServerEventMap, handler: never) => {
				const off = jest.fn(emitter.on(type, handler));
				offs.push(off);
				return off;
			},
		} as unknown as Pick<XMPPServer, 'on'>;
		const waiting = awaitRemoteJoin(events, { localJid: 'alice@rc.tld', roomJid: 'ops@conference.remote.tld', timeoutMs });
		return { emitter, offs, ...waiting };
	};

	afterEach(() => jest.useRealTimers());

	it('R3: settles as joined on the self-presence of the same user in the same room, whatever their case', async () => {
		const { emitter, outcome } = watch();
		emitter.emit('muc.remoteJoined', { roomJid: 'ops@conference.remote.tld', localJid: 'bob@rc.tld', nick: 'bob', occupants: [] });
		emitter.emit('muc.remoteJoined', { roomJid: 'OPS@conference.remote.tld', localJid: 'Alice@rc.tld/xmpp', nick: 'alice', occupants: [] });

		await expect(outcome).resolves.toEqual({ joined: true });
	});

	it('R3: settles with the condition the room refused the join with', async () => {
		const { emitter, outcome } = watch();
		emitter.emit('muc.remoteJoinFailed', {
			roomJid: 'ops@conference.remote.tld',
			localJid: 'alice@rc.tld',
			condition: 'registration-required',
		});

		await expect(outcome).resolves.toEqual({ joined: false, condition: 'registration-required' });
	});

	it('R3: settles as timed out when the room answers nothing in time', async () => {
		jest.useFakeTimers();
		const { outcome } = watch(30_000);
		jest.advanceTimersByTime(30_000);

		await expect(outcome).resolves.toEqual({ joined: false, timedOut: true });
	});

	it('R3: stops listening once settled or cancelled', async () => {
		const settled = watch();
		settled.emitter.emit('muc.remoteJoinFailed', {
			roomJid: 'ops@conference.remote.tld',
			localJid: 'alice@rc.tld',
			condition: 'forbidden',
		});
		await settled.outcome;
		expect(settled.offs.every((off) => off.mock.calls.length > 0)).toBe(true);

		const cancelled = watch();
		cancelled.cancel();
		expect(cancelled.offs.every((off) => off.mock.calls.length > 0)).toBe(true);
	});
});
