import type { IE2EEMessage, IE2EEPinnedMessage, IMessage } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook } from '@testing-library/react';

import { createFakeMessage, createFakeRoom } from '../../tests/mocks/data';
import { getE2EEMessageProtection, useE2EERoomProtection } from './useE2EEProtection';

it.each([
	[true, true, 'standard'],
	[true, false, 'none'],
	[false, true, 'none'],
] as const)('with encryption enabled: %s, a room with encrypted: %s has protection %s', (enabled, encrypted, protection) => {
	const { result } = renderHook(() => useE2EERoomProtection(createFakeRoom({ encrypted })), {
		wrapper: mockAppRoot().withSetting('E2E_Enable', enabled).build(),
	});

	expect(result.current).toBe(protection);
});

it.each([
	['e2e', 'standard'],
	['message_pinned_e2e', 'standard'],
	['message_pinned', 'none'],
	[undefined, 'none'],
] as [IMessage['t'], string][])('a message of type %s has protection %s', (t, protection) => {
	const { result } = renderHook(() => getE2EEMessageProtection(createFakeMessage({ t })));

	expect(result.current).toBe(protection);
});

it.each([
	['the key of the room', 'room-key-id', 'post-quantum'],
	['a key from before the rotation', 'old-key-id', 'standard'],
])('in a room with a post-quantum key, a message encrypted with %s (%s) has protection %s', (_key, kid, protection) => {
	const content = { algorithm: 'rc.v2.aes-sha2', kid, iv: 'iv', ciphertext: 'ciphertext' } as const;
	const roomKey = 'room-key-id.xwing.AAAA.BBBB';

	expect(getE2EEMessageProtection(createFakeMessage<IE2EEMessage>({ t: 'e2e', content }), roomKey)).toBe(protection);
	expect(
		getE2EEMessageProtection(createFakeMessage<IE2EEPinnedMessage>({ t: 'message_pinned_e2e', attachments: [{ content }] }), roomKey),
	).toBe(protection);
});
