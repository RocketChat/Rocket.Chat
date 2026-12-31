import type { IMessage } from '@rocket.chat/core-typings';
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
