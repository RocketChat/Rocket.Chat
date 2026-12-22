import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type TeamsPanelState = {
	expandedTeams: string[];
	toggleTeam: (key: string) => void;
	expandTeam: (key: string) => void;
};

export const useTeamsPanelStore = create<TeamsPanelState>()(
	persist(
		(set) => ({
			expandedTeams: [],
			toggleTeam: (key) =>
				set(({ expandedTeams }) => ({
					expandedTeams: expandedTeams.includes(key) ? expandedTeams.filter((item) => item !== key) : [...expandedTeams, key],
				})),
			expandTeam: (key) => set((state) => (state.expandedTeams.includes(key) ? state : { expandedTeams: [...state.expandedTeams, key] })),
		}),
		{
			name: 'sidebarRail.teamsPanel',
			storage: createJSONStorage(() => localStorage),
			partialize: ({ expandedTeams }) => ({ expandedTeams }),
		},
	),
);
