import { LOCAL_USER_RESOURCE, asLocalFullJid } from './resource';

describe('local full JIDs (fmn-spiral-6 full-jid R1)', () => {
	it('gives a bare local address the local resource', () => {
		expect(asLocalFullJid('alice@rc.tld', 'rc.tld')).toBe(`alice@rc.tld/${LOCAL_USER_RESOURCE}`);
		expect(LOCAL_USER_RESOURCE).toBe('rocketchat');
	});

	it('keeps a full address, a remote address and a domain as they are', () => {
		expect(asLocalFullJid('alice@rc.tld/phone', 'rc.tld')).toBe('alice@rc.tld/phone');
		expect(asLocalFullJid('bob@remote.tld', 'rc.tld')).toBe('bob@remote.tld');
		expect(asLocalFullJid('rc.tld', 'rc.tld')).toBe('rc.tld');
		expect(asLocalFullJid('team@conference.rc.tld', 'rc.tld')).toBe('team@conference.rc.tld');
	});
});
