import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import SidebarRailInbox from './SidebarRailInbox';
import SidebarRailTeams from './SidebarRailTeams';
import { createFakeSubscription } from '../../../tests/mocks/data';
import { useTeamsPanelStore } from '../TeamsPanel/teamsPanelStore';

const mockRoomOpenedHandlers = new Set<(rid: string) => void>();

jest.mock('../../lib/RoomManager', () => ({
	RoomManager: {
		opened: 'eng-main',
		on: (_event: 'opened', handler: (rid: string) => void) => {
			mockRoomOpenedHandlers.add(handler);
			return () => {
				mockRoomOpenedHandlers.delete(handler);
			};
		},
	},
}));

const openRoom = (rid: string) => act(() => mockRoomOpenedHandlers.forEach((handler) => handler(rid)));

const teamRoom = createFakeSubscription({
	rid: 'eng-main',
	name: 'engineering',
	teamId: 'eng',
	teamMain: true,
	open: true,
	alert: true,
	unread: 2,
	userMentions: 0,
	groupMentions: 0,
	tunread: undefined,
});

const roomOutsideTeams = createFakeSubscription({
	rid: 'general',
	name: 'general',
	open: true,
	alert: false,
	unread: 0,
	userMentions: 0,
	groupMentions: 0,
	tunread: undefined,
});

const navigate = jest.fn();

const appRoot = (featuresPreview: { name: string; value: boolean }[]) =>
	mockAppRoot()
		.withSetting('Accounts_AllowFeaturePreview', true)
		.withUserPreference('featuresPreview', featuresPreview)
		.withSubscriptions([teamRoom, roomOutsideTeams])
		.withRouter({ navigate })
		.withTranslations('en', 'core', { __unreadTitle__from__roomTitle__: '{{unreadTitle}} from {{roomTitle}}' })
		.build();

describe('Teams and Inbox rail items', () => {
	afterEach(() => {
		useTeamsPanelStore.setState({ expandedTeams: [] });
		localStorage.clear();
		navigate.mockClear();
	});

	it('should say the unread of the team rooms on the Teams item, open the Teams section from it with the team of the open room expanded and go home, and close it from the Inbox item', async () => {
		render(
			<>
				<SidebarRailInbox />
				<SidebarRailTeams />
			</>,
			{ wrapper: appRoot([{ name: 'sidebarRail', value: true }]) },
		);

		const teams = screen.getByRole('button', { name: /from Teams/ });
		const inbox = screen.getByRole('button', { name: /Inbox/ });
		expect(teams).toHaveTextContent('2');

		await userEvent.click(teams);
		expect(teams).toHaveAttribute('aria-current', 'page');
		expect(inbox).not.toHaveAttribute('aria-current');
		expect(useTeamsPanelStore.getState().expandedTeams).toEqual(['eng']);
		expect(navigate).toHaveBeenCalledWith('/home');

		await userEvent.click(inbox);
		expect(inbox).toHaveAttribute('aria-current', 'page');
		expect(teams).not.toHaveAttribute('aria-current');
	});

	it('should keep Teams marked while a team room opens, and mark Inbox once a room outside any team opens', async () => {
		render(
			<>
				<SidebarRailInbox />
				<SidebarRailTeams />
			</>,
			{ wrapper: appRoot([{ name: 'sidebarRail', value: true }]) },
		);

		const teams = screen.getByRole('button', { name: /from Teams/ });

		await userEvent.click(teams);
		act(() => useTeamsPanelStore.setState({ expandedTeams: [] }));

		openRoom('not-subscribed');
		expect(teams).toHaveAttribute('aria-current', 'page');

		openRoom('eng-main');
		expect(teams).toHaveAttribute('aria-current', 'page');
		expect(useTeamsPanelStore.getState().expandedTeams).toEqual(['eng']);

		openRoom('general');
		expect(teams).not.toHaveAttribute('aria-current');
		expect(screen.getByRole('button', { name: /Inbox/ })).toHaveAttribute('aria-current', 'page');
	});

	it('should have no Teams item while the secondary sidebar preview is on', () => {
		render(<SidebarRailTeams />, {
			wrapper: appRoot([
				{ name: 'sidebarRail', value: true },
				{ name: 'secondarySidebar', value: true },
			]),
		});

		expect(screen.queryByRole('button')).not.toBeInTheDocument();
	});
});
