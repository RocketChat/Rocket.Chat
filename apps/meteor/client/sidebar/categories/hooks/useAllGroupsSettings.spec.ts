import type { ISidebarCategory } from '@rocket.chat/core-typings';
import { useUserPreference } from '@rocket.chat/ui-contexts';
import { renderHook } from '@testing-library/react';

import { useAllGroupsSettings } from './useAllGroupsSettings';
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

const mutate = jest.fn();

const withCategories = (rawCategories: ISidebarCategory[]) =>
	jest
		.mocked(useUserSidebarCategories)
		.mockReturnValue({ rawCategories, customCategories: rawCategories.filter((entry) => !entry.default) });

beforeEach(() => {
	mutate.mockClear();
	jest.mocked(useUserPreference).mockReturnValue(undefined); // sidebarSectionsOrder falls back to SIDEBAR_SYSTEM_GROUP_KEYS
	jest.mocked(usePersistCategoriesMutation).mockReturnValue({ mutate } as any);
	withCategories([]);
});

describe('useAllGroupsSettings', () => {
	it('ignores what a dynamic group has stored', () => {
		withCategories([{ _id: 'Unread', name: 'Unread', default: true, activityFilterHours: 24, showUnreads: true }]);

		const { result } = renderHook(() => useAllGroupsSettings());

		expect(result.current.activityFilterHours).toEqual({ mixed: false, value: undefined });
		expect(result.current.showUnreads).toEqual({ mixed: false, value: false });
	});
});
