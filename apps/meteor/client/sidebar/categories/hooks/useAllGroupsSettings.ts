import type { ISidebarCategory } from '@rocket.chat/core-typings';
import { useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useCallback, useMemo } from 'react';

import { withDynamicFirst } from '../../hooks/useCategoryList';
import { useSidebarSectionsOrder } from '../../hooks/useSidebarSectionsOrder';
import { isActivityFilterable, useStoredActivityFilters } from './useActivityFilter';
import { usePersistCategoriesMutation } from './usePersistCategoriesMutation';
import { useUserSidebarCategories } from './useUserSidebarCategories';

export type SharedSetting<T> = { mixed: false; value: T } | { mixed: true };

const sharedValue = <T>(values: T[]): SharedSetting<T> =>
	values.every((value) => value === values[0]) ? { mixed: false, value: values[0] } : { mixed: true };

export const useAllGroupsGroupKeys = (): string[] => {
	const { rawCategories } = useUserSidebarCategories();
	const sidebarSectionsOrder = useSidebarSectionsOrder();

	return useMemo(
		() =>
			withDynamicFirst(
				rawCategories.map((entry) => entry._id),
				sidebarSectionsOrder,
			).filter(isActivityFilterable),
		[rawCategories, sidebarSectionsOrder],
	);
};

export const useAllGroupsSettings = () => {
	const { rawCategories } = useUserSidebarCategories();
	const sidebarSectionsOrder = useSidebarSectionsOrder();
	const groupKeys = useAllGroupsGroupKeys();
	const dispatchToastMessage = useToastMessageDispatch();
	const { mutate: persistCategories } = usePersistCategoriesMutation({
		onError: (error) => dispatchToastMessage({ type: 'error', message: error }),
	});

	const entries = useMemo(() => groupKeys.map((id) => rawCategories.find((entry) => entry._id === id)), [groupKeys, rawCategories]);

	// UI-PREVIEW ONLY: the activity filter lives in this browser's localStorage here (see useActivityFilter), so
	// "All groups" reads the window there and writes it there for every group; the unread toggles still go to the
	// preference, which the server already accepts.
	const [filters, setFilters] = useStoredActivityFilters();
	const activityFilterHours = useMemo(() => sharedValue(groupKeys.map((id) => filters[id])), [groupKeys, filters]);
	const showUnreads = useMemo(() => sharedValue(entries.map((entry) => Boolean(entry?.showUnreads))), [entries]);
	const keepUnreadsOnTop = useMemo(() => sharedValue(entries.map((entry) => Boolean(entry?.keepUnreadsOnTop))), [entries]);

	const setForAllGroups = useCallback(
		(patch: Partial<ISidebarCategory>) => {
			const entryMap = new Map(rawCategories.map((entry) => [entry._id, entry]));
			for (const id of groupKeys) {
				entryMap.set(id, { ...(entryMap.get(id) ?? { _id: id, name: id, default: true }), ...patch });
			}

			const merged = withDynamicFirst([...entryMap.keys()], sidebarSectionsOrder);

			persistCategories(merged.map((key) => entryMap.get(key) ?? { _id: key, name: key, default: true }));
		},
		[rawCategories, groupKeys, sidebarSectionsOrder, persistCategories],
	);

	const setActivityFilterHours = useCallback(
		(hours: number | undefined) =>
			setFilters((current) => {
				const next = { ...current };
				for (const id of groupKeys) {
					if (hours) {
						next[id] = hours;
					} else {
						delete next[id];
					}
				}
				return next;
			}),
		[groupKeys, setFilters],
	);
	const setShowUnreads = useCallback((enabled: boolean) => setForAllGroups({ showUnreads: enabled }), [setForAllGroups]);
	const setKeepUnreadsOnTop = useCallback((enabled: boolean) => setForAllGroups({ keepUnreadsOnTop: enabled }), [setForAllGroups]);

	return { groupKeys, activityFilterHours, showUnreads, keepUnreadsOnTop, setActivityFilterHours, setShowUnreads, setKeepUnreadsOnTop };
};
