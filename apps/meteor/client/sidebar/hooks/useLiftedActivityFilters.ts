import { create } from 'zustand';

/** The groups whose activity filter is lifted for this session, each with the window it was lifted at. */
export type LiftedActivityFilters = Readonly<Record<string, number>>;

type LiftedActivityFiltersState = {
	liftedFilters: LiftedActivityFilters;
	toggleLifted: (groupKey: string, activityFilterHours: number) => void;
	dropLifted: (groupKeys: readonly string[]) => void;
};

/**
 * Lifting a group's activity filter from its chip lasts for this session only, and only for the window it was
 * lifted at: a lift is dropped as soon as a window is chosen for the group, from its own menu or from "All
 * groups", so the choice applies right away and an old lift never comes back with it.
 */
export const useLiftedActivityFilters = create<LiftedActivityFiltersState>()((set) => ({
	liftedFilters: {},
	toggleLifted: (groupKey, activityFilterHours) =>
		set(({ liftedFilters: { [groupKey]: lifted, ...others } }) => ({
			liftedFilters: lifted === activityFilterHours ? others : { ...others, [groupKey]: activityFilterHours },
		})),
	dropLifted: (groupKeys) =>
		set((state) => {
			if (!groupKeys.some((groupKey) => groupKey in state.liftedFilters)) {
				return state;
			}
			const others = { ...state.liftedFilters };
			for (const groupKey of groupKeys) {
				delete others[groupKey];
			}
			return { liftedFilters: others };
		}),
}));
