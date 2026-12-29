import { localLiveKitIdentityFor, remoteLiveKitIdentityFor } from './identities.js';

// Test vectors from protocol.md §4.3, the identity Element Call derives from a membership (§4.1).
const MEMBER = { userId: '@alice:example.com', deviceId: 'DEVICE123' };
const PLAIN = '@alice:example.com:DEVICE123';

describe('LiveKit identities of this server users', () => {
	it('mints the identity Element Call expects of a member naming a token service', () => {
		expect(localLiveKitIdentityFor(MEMBER)).toBe(PLAIN);
	});
});

describe('LiveKit identities of other servers members', () => {
	it('expects the identity Element Call derives from their membership', () => {
		expect(remoteLiveKitIdentityFor(MEMBER)).toBe(PLAIN);
	});
});
