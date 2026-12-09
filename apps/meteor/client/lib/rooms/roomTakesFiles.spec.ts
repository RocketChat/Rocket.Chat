import { roomTakesFiles } from './roomTakesFiles';

describe('roomTakesFiles (xmpp-server fmn-spiral-6 file-transfer R5)', () => {
	it('takes files in a room of this server only, not in a room or direct message federated over XMPP', () => {
		expect(roomTakesFiles({ _id: 'r1', t: 'c' })).toBe(true);
		expect(
			roomTakesFiles({
				_id: 'r2',
				t: 'p',
				xmppFederation: { version: 1, role: 'host-muc', origin: 'rc.tld', muc: 'team@conference.rc.tld' },
			}),
		).toBe(false);
		expect(
			roomTakesFiles({
				_id: 'r3',
				t: 'd',
				xmppFederation: { version: 1, role: 'dm', origin: 'rc.tld', with: 'ben@prosody.test' },
			} as never),
		).toBe(false);
	});
});
