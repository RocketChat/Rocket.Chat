import { create } from 'zustand';

export type LiftedActivityFilters = Readonly<Record<string, number>>;

type LiftedActivityFiltersState = {
	liftedFilters: LiftedActivityFilters;
	toggleLifted: (groupKey: string, activityFilterHours: number) => void;
	dropLifted: (groupKeys: readonly string[]) => void;
};

/** A lift lasts for this session, and is dropped whenever a window is chosen for its group. */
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

/** A lift belongs to the user who made it: the next one to sign in on this tab starts with every filter applied. */
export const forgetLiftedActivityFilters = (): void => useLiftedActivityFilters.setState({ liftedFilters: {} });
