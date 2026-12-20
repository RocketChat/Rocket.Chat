import { renderHook } from '@testing-library/react';

import { remoteHandsOf, useFederatedSignals } from './useFederatedSignals.js';

const postHand = jest.fn();

jest.mock('@rocket.chat/ui-contexts', () => ({
	useEndpoint: (_method: string, path: string) => (path.endsWith('.hand') ? postHand : jest.fn(async () => undefined)),
	useStream: () => jest.fn(),
}));

const member = (id: string, federation: Record<string, unknown>, presence: Record<string, unknown> = { joined: true }) => ({
	_id: id,
	username: id,
	name: id,
	...presence,
	federation: { serverName: 'rc2', transport: 'wss://lk.rc2', livekitIdentity: `h-${id}`, local: false, ...federation },
});

describe('remoteHandsOf', () => {
	it('reads when each member of another server raised their hand, from its serialized date', () => {
		expect(remoteHandsOf([member('carol', { handRaisedAt: '2026-10-15T12:00:00.000Z' })] as any)).toEqual({
			carol: Date.parse('2026-10-15T12:00:00.000Z'),
		});
	});

	it('leaves out hands that are down, this server’s members and members who left', () => {
		expect(
			remoteHandsOf([
				member('dave', {}),
				member('alice', { local: true, handRaisedAt: '2026-10-15T12:00:00.000Z' }),
				member('erin', { handRaisedAt: '2026-10-15T12:00:00.000Z' }, { joined: true, leftAt: '2026-10-15T12:05:00.000Z' }),
			] as any),
		).toEqual({});
	});
});

describe('useFederatedSignals', () => {
	// A raise still on the way when the hand goes down again must not land after the lowering.
	it('sends the reader’s hand one request at a time, in the order the reader moved it, past a failed one', async () => {
		const sent: boolean[] = [];
		let releaseFirst: () => void = () => undefined;
		postHand.mockImplementationOnce(
			({ raised }: { raised: boolean }) =>
				new Promise<void>((_resolve, reject) => {
					releaseFirst = () => {
						sent.push(raised);
						reject(new Error('unreachable'));
					};
				}),
		);
		postHand.mockImplementation(async ({ raised }: { raised: boolean }) => {
			sent.push(raised);
		});
		const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

		const { result } = renderHook(() => useFederatedSignals('call1', []));
		result.current.raiseHand(true);
		result.current.raiseHand(false);
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(postHand).toHaveBeenCalledTimes(1);

		releaseFirst();
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(sent).toEqual([true, false]);
		warn.mockRestore();
	});
});
