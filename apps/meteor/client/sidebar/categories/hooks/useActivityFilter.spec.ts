import type { ISidebarCategory } from '@rocket.chat/core-typings';
import { useUserPreference } from '@rocket.chat/ui-contexts';
import { act, renderHook } from '@testing-library/react';

import { useActivityFilterClock, useSetActivityFilterHours } from './useActivityFilter';
import { usePersistCategoriesMutation } from './usePersistCategoriesMutation';
import { useUserSidebarCategories } from './useUserSidebarCategories';

jest.mock('@rocket.chat/ui-contexts', () => ({
	useUserPreference: jest.fn(),
	useToastMessageDispatch: () => jest.fn(),
}));

jest.mock('./usePersistCategoriesMutation', () => ({
	usePersistCategoriesMutation: jest.fn(),
}));

jest.mock('./useUserSidebarCategories', () => ({
	useUserSidebarCategories: jest.fn(),
}));

const mockedUseUserPreference = jest.mocked(useUserPreference);
const mockedUsePersistCategoriesMutation = jest.mocked(usePersistCategoriesMutation);
const mockedUseUserSidebarCategories = jest.mocked(useUserSidebarCategories);

const mutate = jest.fn();

const persistedEntry = (id: string): ISidebarCategory | undefined =>
	mutate.mock.calls[0][0].find((entry: ISidebarCategory) => entry._id === id);

const withCategories = (rawCategories: ISidebarCategory[]) =>
	mockedUseUserSidebarCategories.mockReturnValue({ rawCategories, customCategories: rawCategories.filter((entry) => !entry.default) });

beforeEach(() => {
	mutate.mockClear();
	mockedUseUserPreference.mockReturnValue(undefined); // sidebarSectionsOrder falls back to SIDEBAR_SYSTEM_GROUP_KEYS
	mockedUsePersistCategoriesMutation.mockReturnValue({ mutate } as any);
	withCategories([]);
});

describe('useSetActivityFilterHours', () => {
	it('creates the entry of a system group missing from the stored sections order', () => {
		mockedUseUserPreference.mockReturnValue(['Direct_Messages', 'Channels']);

		const { result } = renderHook(() => useSetActivityFilterHours());

		act(() => result.current('Teams', 24));

		expect(persistedEntry('Teams')).toEqual({ _id: 'Teams', name: 'Teams', default: true, activityFilterHours: 24 });
	});

	it('clears the filter', () => {
		withCategories([{ _id: 'custom', name: 'Work', activityFilterHours: 168 }]);

		const { result } = renderHook(() => useSetActivityFilterHours());

		act(() => result.current('custom', undefined));

		expect(persistedEntry('custom')).toEqual({ _id: 'custom', name: 'Work', activityFilterHours: undefined });
	});
});

describe('useActivityFilterClock', () => {
	beforeEach(() => jest.useFakeTimers());
	afterEach(() => jest.useRealTimers());

	it('moves forward while enabled', () => {
		const { result } = renderHook(() => useActivityFilterClock(true));
		const start = result.current;

		act(() => {
			jest.advanceTimersByTime(5 * 60 * 1000);
		});

		expect(result.current).toBeGreaterThan(start);
	});
});
