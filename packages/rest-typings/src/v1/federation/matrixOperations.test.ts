import type { FederationEndpoints } from './index';

type Post = FederationEndpoints['/v1/federation.e2ee']['POST'];

// Type-only regression cases. The REST client extracts the parameter from this signature.
function checkOperations(post: Post) {
	const deviceId = 'RC1';
	const rid = 'dm';
	post({ deviceId, op: 'sync', body: { since: 'token' } });
	// @ts-expect-error attachment bytes do not travel over the JSON device endpoint
	post({ deviceId, rid, op: 'uploadMedia', body: { data: 'AA==' } });
	// @ts-expect-error files are retrieved from the binary media endpoint
	post({ deviceId, rid, op: 'downloadMedia', body: { url: 'mxc://rc/1' } });
	const account = post({ deviceId, op: 'info', body: {} });
	const room = post({ deviceId, rid, op: 'info', body: {} });
	const proof = { messageId: 'mid', sessionId: 'session', ciphertextHash: 'a'.repeat(64) };
	const delivery: 'accepted' | 'absent' | 'conflict' = post({ deviceId, rid, op: 'delivery', body: proof }).result.status;
	// @ts-expect-error a delivery check must name its room
	post({ deviceId, op: 'delivery', body: proof });
	// @ts-expect-error a message id alone cannot establish delivery
	post({ deviceId, rid, op: 'delivery', body: { messageId: 'mid' } });
	// @ts-expect-error room status is not the login status
	const { status } = room.result;
	// @ts-expect-error account info does not resolve a room
	const { encryption } = account.result;
	// @ts-expect-error a room cannot change the account-wide sync scope
	post({ deviceId, rid, op: 'sync', body: {} });
	// @ts-expect-error device revocation must specify a device
	post({ deviceId, op: 'revoke', body: {} });
	// @ts-expect-error identity reset uses a separate route
	post({ deviceId, op: 'resetIdentity', body: {} });
	// @ts-expect-error typo in operation
	post({ deviceId, op: 'sycn', body: {} });
	// @ts-expect-error an account info request has no room parameters
	post({ deviceId, op: 'info', body: { peers: [] } });
	return { status, encryption, delivery };
}

void checkOperations;
