import type { ISidebarCategory } from '@rocket.chat/core-typings';
import { useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useCallback, useMemo } from 'react';

import { withDynamicFirst } from '../../hooks/useCategoryList';
import { useSidebarSectionsOrder } from '../../hooks/useSidebarSectionsOrder';
import { isActivityFilterable } from './useActivityFilter';
import { usePersistCategoriesMutation } from './usePersistCategoriesMutation';
import { useUserSidebarCategories } from './useUserSidebarCategories';

export type SharedSetting<T> = { mixed: false; value: T } | { mixed: true };

const sharedValue = <T>(values: T[]): SharedSetting<T> =>
	values.every((value) => value === values[0]) ? { mixed: false, value: values[0] } : { mixed: true };

/** The groups "All groups" writes to: every group that can be filtered, in the sidebar's order. */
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

/** Reads each setting across every group, `mixed` once they disagree, and writes one value to all of them. */
export const useAllGroupsSettings = () => {
	const { rawCategories } = useUserSidebarCategories();
	const sidebarSectionsOrder = useSidebarSectionsOrder();
	const groupKeys = useAllGroupsGroupKeys();
	const dispatchToastMessage = useToastMessageDispatch();
	const { mutate: persistCategories } = usePersistCategoriesMutation({
		onError: (error) => dispatchToastMessage({ type: 'error', message: error }),
	});

	const entries = useMemo(() => groupKeys.map((id) => rawCategories.find((entry) => entry._id === id)), [groupKeys, rawCategories]);

	const activityFilterHours = useMemo(() => sharedValue(entries.map((entry) => entry?.activityFilterHours)), [entries]);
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
		(hours: number | undefined) => setForAllGroups({ activityFilterHours: hours }),
		[setForAllGroups],
	);
	const setShowUnreads = useCallback((enabled: boolean) => setForAllGroups({ showUnreads: enabled }), [setForAllGroups]);
	const setKeepUnreadsOnTop = useCallback((enabled: boolean) => setForAllGroups({ keepUnreadsOnTop: enabled }), [setForAllGroups]);

	return { groupKeys, activityFilterHours, showUnreads, keepUnreadsOnTop, setActivityFilterHours, setShowUnreads, setKeepUnreadsOnTop };
};
