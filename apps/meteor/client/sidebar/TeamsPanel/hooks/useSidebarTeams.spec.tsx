import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, renderHook, waitFor } from '@testing-library/react';

import { useSaveSidebarTeams } from './useSidebarTeams';

it('should save every team in its new order with its unread options, and save nothing for a move past either end', async () => {
	const setPreferences = jest.fn();
	const { result } = renderHook(() => useSaveSidebarTeams(), {
		wrapper: mockAppRoot()
			.withUserPreference('sidebarTeams', [{ _id: 'eng', showUnreads: true }])
			.withEndpoint('POST', '/v1/users.setPreferences', (params) => {
				setPreferences(params);
				return { user: { _id: 'user', settings: {} } };
			})
			.build(),
	});

	act(() => result.current.moveTeam(['eng', 'ops'], 'eng', 'up'));
	act(() => result.current.moveTeam(['eng', 'ops'], 'ops', 'down'));
	act(() => result.current.moveTeam(['eng', 'ops'], 'ops', 'up'));
	act(() => result.current.setTeamUnreads(['eng', 'ops'], 'ops', 'keepUnreadsOnTop', true));

	await waitFor(() => expect(setPreferences).toHaveBeenCalledTimes(2));
	expect(setPreferences).toHaveBeenNthCalledWith(1, { data: { sidebarTeams: [{ _id: 'ops' }, { _id: 'eng', showUnreads: true }] } });
	expect(setPreferences).toHaveBeenNthCalledWith(2, {
		data: {
			sidebarTeams: [
				{ _id: 'eng', showUnreads: true },
				{ _id: 'ops', keepUnreadsOnTop: true },
			],
		},
	});
});
