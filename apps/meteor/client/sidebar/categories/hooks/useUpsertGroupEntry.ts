import type { ISidebarCategory } from '@rocket.chat/core-typings';
import { useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useCallback } from 'react';

import { usePersistCategoriesMutation } from './usePersistCategoriesMutation';
import { useUserSidebarCategories } from './useUserSidebarCategories';
import { withDynamicFirst } from '../../hooks/useCategoryList';
import { useSidebarSectionsOrder } from '../../hooks/useSidebarSectionsOrder';

/** Persists display metadata for a group, creating its `sidebarCategories` entry when it has none yet. */
export const useUpsertGroupEntry = () => {
	const { rawCategories } = useUserSidebarCategories();
	const sidebarSectionsOrder = useSidebarSectionsOrder();
	const dispatchToastMessage = useToastMessageDispatch();
	const { mutate } = usePersistCategoriesMutation();
	const persistCategories = useCallback(
		(categories: ISidebarCategory[]) => mutate(categories, { onError: (error) => dispatchToastMessage({ type: 'error', message: error }) }),
		[mutate, dispatchToastMessage],
	);

	return useCallback(
		(id: string, patch: Partial<ISidebarCategory>) => {
			const existing = rawCategories.find((entry) => entry._id === id);
			if (existing) {
				persistCategories(rawCategories.map((entry) => (entry._id === id ? { ...entry, ...patch } : entry)));
				return;
			}

			const entryMap = new Map(rawCategories?.map((entry) => [entry._id, entry]));
			entryMap.set(id, { _id: id, name: id, default: true, ...patch });

			// The new entry is listed explicitly: a system group missing from an older `sidebarSectionsOrder` would
			// otherwise be left out of the written list, and its patch lost.
			const merged = withDynamicFirst([...rawCategories.map((entry) => entry._id), id], sidebarSectionsOrder);

			persistCategories(merged.map((key) => entryMap.get(key) ?? { _id: key, name: key, default: true }));
		},
		[rawCategories, sidebarSectionsOrder, persistCategories],
	);
};
