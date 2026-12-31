import type { ISidebarTeam } from '@rocket.chat/core-typings';
import { useEndpoint, useToastMessageDispatch, useUserPreference } from '@rocket.chat/ui-contexts';
import { useMutation } from '@tanstack/react-query';
import { useMemo } from 'react';

export type TeamUnreadOptions = Omit<ISidebarTeam, '_id'>;

const emptyTeams: ISidebarTeam[] = [];

export const useSidebarTeams = () => {
	const sidebarTeams = useUserPreference<ISidebarTeam[]>('sidebarTeams') ?? emptyTeams;

	const teamsOrder = useMemo(() => sidebarTeams.map(({ _id }) => _id), [sidebarTeams]);

	const teamsUnreads = useMemo(
		() => Object.fromEntries(sidebarTeams.map(({ _id, ...options }) => [_id, options])) as Record<string, TeamUnreadOptions>,
		[sidebarTeams],
	);

	return { teamsOrder, teamsUnreads };
};

export const useSaveSidebarTeams = () => {
	const { teamsUnreads } = useSidebarTeams();
	const saveUserPreferences = useEndpoint('POST', '/v1/users.setPreferences');
	const dispatchToastMessage = useToastMessageDispatch();

	const { mutate: saveSidebarTeams, mutateAsync: saveSidebarTeamsAsync } = useMutation({
		mutationFn: (teams: ISidebarTeam[]) => saveUserPreferences({ data: { sidebarTeams: teams } }),
	});

	const showOrderError = (error: unknown) => dispatchToastMessage({ type: 'error', message: error });

	const toSidebarTeams = (keys: string[], changed?: { key: string; options: TeamUnreadOptions }) =>
		keys.map((key) => ({ _id: key, ...teamsUnreads[key], ...(changed?.key === key && changed.options) }));

	const saveTeamOrder = (keys: string[]) => saveSidebarTeamsAsync(toSidebarTeams(keys), { onError: showOrderError });

	const moveTeam = (currentKeys: string[], key: string, direction: 'up' | 'down') => {
		const index = currentKeys.indexOf(key);
		const target = direction === 'up' ? index - 1 : index + 1;

		if (index === -1 || target < 0 || target >= currentKeys.length) {
			return;
		}

		const keys = [...currentKeys];
		[keys[index], keys[target]] = [keys[target], keys[index]];
		saveSidebarTeams(toSidebarTeams(keys), { onError: showOrderError });
	};

	const setTeamUnreads = (currentKeys: string[], key: string, option: keyof TeamUnreadOptions, value: boolean) =>
		saveSidebarTeams(toSidebarTeams(currentKeys, { key, options: { [option]: value } }));

	return { moveTeam, setTeamUnreads, saveTeamOrder };
};
