import { useUserPreference } from '@rocket.chat/ui-contexts';
import { renderHook } from '@testing-library/react';

import { useUserSidebarCategories } from './useUserSidebarCategories';

jest.mock('@rocket.chat/ui-contexts', () => ({
	useUserPreference: jest.fn(),
}));

const mockedUseUserPreference = jest.mocked(useUserPreference);

const ids = (entries: { _id: string }[]) => entries.map(({ _id }) => _id);

it('returns an empty list when the preference is unset', () => {
	mockedUseUserPreference.mockReturnValue(undefined);

	const { result } = renderHook(() => useUserSidebarCategories());

	expect(result.current.rawCategories).toEqual([]);
	expect(result.current.customCategories).toEqual([]);
});

it('keeps custom categories and their stored metadata', () => {
	mockedUseUserPreference.mockReturnValue([
		{ _id: 'Favorites', name: 'Favorites', default: true },
		{ _id: 'custom-xyz', name: 'Work', showUnreads: true },
	]);

	const { result } = renderHook(() => useUserSidebarCategories());

	expect(ids(result.current.rawCategories)).toEqual(['Favorites', 'custom-xyz']);
	expect(result.current.customCategories).toEqual([{ _id: 'custom-xyz', name: 'Work', showUnreads: true }]);
});
