import { roomTakesMessageAction } from './roomTakesMessageAction';

const xmppRoom = {
	_id: 'r2',
	t: 'p',
	xmppFederation: { version: 1, role: 'host-muc', origin: 'rc.tld', muc: 'team@conference.rc.tld' },
} as const;
const xmppDirect = {
	_id: 'r3',
	t: 'd',
	xmppFederation: { version: 1, role: 'dm', origin: 'rc.tld', with: 'ben@prosody.test' },
} as never;

describe('roomTakesMessageAction (xmpp-server fmn-spiral-6 message-actions R4)', () => {
	it.each(['reaction', 'quote', 'thread'] as const)('takes a %s in a room of this server only', (action) => {
		expect(roomTakesMessageAction({ _id: 'r1', t: 'c' }, action)).toBe(true);
		expect(roomTakesMessageAction(xmppRoom, action)).toBe(false);
		expect(roomTakesMessageAction(xmppDirect, action)).toBe(false);
	});
});
