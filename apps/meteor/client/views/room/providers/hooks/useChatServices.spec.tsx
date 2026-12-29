import type { ISetting } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook } from '@testing-library/react';

import { PublicSettings } from '../../../../stores';
import { useChatServices } from './useChatServices';

const storeSetting = (value: number) => PublicSettings.state.store({ _id: 'Message_MaxAllowedSize', value } as ISetting);

afterEach(() => PublicSettings.state.replaceAll([]));

it('should read permissions and the user of the app on demand', () => {
	const { result } = renderHook(() => useChatServices(), {
		wrapper: mockAppRoot().withJohnDoe().withPermission('delete-own-message').build(),
	});

	expect(result.current.hasPermission('delete-own-message')).toBe(true);
	expect(result.current.hasAtLeastOnePermission(['force-delete-message'])).toBe(false);
	expect(result.current.getUser()?.username).toBe('john.doe');
});

it('should answer with the public settings even when the settings context lacks them', () => {
	storeSetting(10);
	const { result } = renderHook(() => useChatServices(), { wrapper: mockAppRoot().build() });

	expect(result.current.getSetting('Message_MaxAllowedSize', 0)).toBe(10);
	expect(result.current.getSetting('Unknown_Setting', true)).toBe(true);
});

it('should keep the same services and answer with the current value when a setting changes', () => {
	storeSetting(10);
	const { result, rerender } = renderHook(() => useChatServices(), { wrapper: mockAppRoot().build() });
	const services = result.current;

	storeSetting(20);
	rerender();

	expect(result.current).toBe(services);
	expect(services.getSetting('Message_MaxAllowedSize', 0)).toBe(20);
});
