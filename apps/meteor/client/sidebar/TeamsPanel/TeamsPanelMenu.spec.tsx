import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import TeamsPanelMenu from './TeamsPanelMenu';
import type { SidebarTeam } from './hooks/useTeamsList';
import { useTeamsPanelStore } from './teamsPanelStore';
import { createFakeSubscription } from '../../../tests/mocks/data';
import { roomCoordinator } from '../../lib/rooms/roomCoordinator';
import { emptyUnreadInfo } from '../lib/unreadRooms';

jest.mock('../../lib/rooms/roomCoordinator', () => ({
	roomCoordinator: { openRouteLink: jest.fn() },
}));

const main = createFakeSubscription({ rid: 'eng-main', name: 'engineering', t: 'c', teamId: 'eng', teamMain: true });

const team: SidebarTeam = {
	key: 'eng',
	title: 'Engineering',
	main,
	rooms: [],
	expanded: false,
	unreadOptions: {},
	unreadInfo: emptyUnreadInfo(),
};

const onMoveUp = jest.fn();

const renderMenu = () =>
	render(<TeamsPanelMenu team={team} canMoveUp canMoveDown={false} onMoveUp={onMoveUp} onMoveDown={jest.fn()} />, {
		wrapper: mockAppRoot()
			.withTranslations('en', 'core', {
				Options: 'Options',
				Move_up: 'Move up',
				Move_down: 'Move down',
				Teams_Info: 'Team info',
				Always_display: 'Always display',
			})
			.build(),
	});

const openMenu = () => userEvent.click(screen.getByRole('button', { name: 'Options' }));

let unsubscribe: () => void;

afterEach(() => {
	unsubscribe?.();
	useTeamsPanelStore.setState({ teamsUnreads: {} });
	localStorage.clear();
	jest.clearAllMocks();
});

it('should move the team, and open Team info in the team main room', async () => {
	renderMenu();

	await openMenu();
	await userEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'Move up' }));
	expect(onMoveUp).toHaveBeenCalledTimes(1);

	await openMenu();
	expect(await screen.findByRole('menuitemcheckbox', { name: 'Move down' })).toHaveAttribute('aria-disabled', 'true');
	await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Team info' }));
	expect(roomCoordinator.openRouteLink).toHaveBeenCalledWith('c', { rid: 'eng-main', name: 'engineering' }, undefined, {
		routeParamsOverrides: { tab: 'team-info' },
	});
});

it('should turn an unread option on once per click on its switch', async () => {
	const onChange = jest.fn();
	unsubscribe = useTeamsPanelStore.subscribe(onChange);
	renderMenu();

	await openMenu();
	const toggleSwitch = within(await screen.findByRole('menuitemcheckbox', { name: /Always display/ })).getByRole('checkbox');
	await userEvent.click(toggleSwitch.closest('label') as HTMLLabelElement);

	expect(onChange).toHaveBeenCalledTimes(1);
	expect(useTeamsPanelStore.getState().teamsUnreads).toEqual({ eng: { showUnreads: true } });
});
