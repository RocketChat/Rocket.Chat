import { localLiveKitIdentityFor, remoteLiveKitIdentitiesFor } from './identities';

// Test vectors from protocol.md §4.3, the identities each client generation derives (§4.1).
const MEMBER = { userId: '@alice:example.com', deviceId: 'DEVICE123', memberId: '2f4c3a1e-8d1b-4c39-9b1f-0a7e6c2d5b10' };
const PLAIN = '@alice:example.com:DEVICE123';
const THREE_TUPLE = 'vu2cNfg0JmLFFMg3dVov9ejilJ/kWq/40z2RuIpNTTI';

describe('LiveKit identities of this server users', () => {
	it('mints the identity current Element Call expects of a member naming a token service', () => {
		expect(localLiveKitIdentityFor(MEMBER)).toBe(PLAIN);
	});
});

describe('LiveKit identities of other servers members', () => {
	it('knows a compatibility member by one identity in every generation', () => {
		expect(remoteLiveKitIdentitiesFor({ ...MEMBER, form: 'compatibility' })).toEqual({
			livekitIdentity: PLAIN,
			livekitIdentityAliases: [],
		});
	});

	it('expects a Matrix 2.0 member as current Element Call does, and as Element Call 0.26 does', () => {
		expect(remoteLiveKitIdentitiesFor({ ...MEMBER, form: 'matrix_2_0' })).toEqual({
			livekitIdentity: PLAIN,
			livekitIdentityAliases: [THREE_TUPLE],
		});
	});
});
