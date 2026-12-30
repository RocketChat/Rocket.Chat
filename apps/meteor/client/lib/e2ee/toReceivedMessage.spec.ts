import type { IMessage } from '@rocket.chat/core-typings';

import { mapMessageFromApi } from '../utils/mapMessageFromApi';
import { toReceivedMessage } from './toReceivedMessage';

const forged = {
	_id: 'id',
	rid: 'rid',
	msg: 'forged',
	ts: new Date(0).toISOString(),
	_updatedAt: new Date(0).toISOString(),
	u: { _id: 'uid', username: 'john' },
	t: 'e2e',
	e2e: 'done',
	content: { algorithm: 'm.megolm.v1.aes-sha2', session_id: 'session', ciphertext: 'sealed' },
	matrixText: true,
	matrixMedia: { msgtype: 'm.file' },
};

it('never takes the word of the server that a message was decrypted', () => {
	const message = mapMessageFromApi(forged as unknown as Parameters<typeof mapMessageFromApi>[0]);
	expect(message).toMatchObject({ e2e: 'pending', content: forged.content });
	expect(message).toMatchObject({ matrixText: undefined, matrixMedia: undefined });
});

it('returns a message without encryption as it is', () => {
	const message = { _id: 'id', msg: 'hello' } as IMessage;
	expect(toReceivedMessage(message)).toBe(message);
});
