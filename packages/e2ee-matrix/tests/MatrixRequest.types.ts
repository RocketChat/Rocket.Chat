import type { MatrixOperations } from '@rocket.chat/rest-typings';

import type { MatrixDevice } from '../src/MatrixDevice.js';

// Compile only: the browser owns authorization and the device owns the transaction payload.
export async function matrixRequestContract(request: Parameters<typeof MatrixDevice.open>[2], op: 'query' | 'claim') {
	const { events, ids } = await request('controlSync', { peer: '@alice:example.org' });
	if (events.length) await request('controlAck', { ids });
	const { event_id } = await request('verificationSend', { type: 'm.key.verification.ready', content: {} });
	const { event_id: encrypted } = await request('verificationEvent', {
		algorithm: 'm.megolm.v1.aes-sha2',
		ciphertext: 'encrypted',
		session_id: 'session',
	});
	const receipts: string[] = [event_id, encrypted];

	// @ts-expect-error The raw REST info operation needs an explicit account or room scope.
	await request('info', {});
	// @ts-expect-error A claim cannot use the query payload.
	await request('claim', { device_keys: {} });
	// @ts-expect-error A dynamic operation must stay paired with the right body.
	await request(op, { device_keys: {} });
	// @ts-expect-error A restore must identify the session as well as the room.
	await request('restoreSession', { version: 'v1', roomId: '!room:example.org' });
	// @ts-expect-error The owner supplies authorization from the current room, not from the device.
	await request('verificationSend', { type: 'm.key.verification.ready', content: {}, revision: 'stale' });
	// @ts-expect-error Encrypted verification events require Megolm ciphertext.
	await request('verificationEvent', { type: 'm.key.verification.ready', content: {} });
	// @ts-expect-error Interactive reset requests belong to the initiating tab, not the shared device transport.
	await request('resetIdentity', {} as MatrixOperations['resetIdentity']['body']);
	// @ts-expect-error A sync result is not an event receipt.
	const { event_id: invalid } = await request('sync', {});
	return { receipts, invalid };
}
