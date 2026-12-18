import type { ISidebarCategory } from '@rocket.chat/core-typings';
import { useUserPreference } from '@rocket.chat/ui-contexts';
import { useMemo } from 'react';

export type MovableRoom = { rid: string; name?: string; isFavorite?: boolean; categoryId?: string };

export const FAVORITES_TARGET = 'favorites';

export const useUserSidebarCategories = () => {
	const allEntries = useUserPreference<ISidebarCategory[]>('sidebarCategories');

	return useMemo(() => {
		const rawCategories = allEntries ?? [];
		const customCategories = rawCategories.filter((entry) => !entry.default);
		return { rawCategories, customCategories };
	}, [allEntries]);
};
