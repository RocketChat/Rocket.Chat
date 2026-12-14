import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';

import TeamsPanel from './TeamsPanel';
import { useTeamsPanelStore } from './teamsPanelStore';
import { createFakeSubscription } from '../../../tests/mocks/data';

type MockGroup = { key: string; group: unknown; items: SubscriptionWithRoom[] };

jest.mock('../components/SidebarVirtualList', () => ({
	__esModule: true,
	default: ({
		groups,
		renderGroup,
		renderItem,
	}: {
		groups: MockGroup[];
		renderGroup: (group: unknown, groupIndex: number) => ReactNode;
		renderItem: (item: SubscriptionWithRoom, itemIndex: number, group: unknown, groupIndex: number, rowIndex: number) => ReactNode;
	}) => (
		<div>
			{groups.map(({ key, group, items }, groupIndex) => (
				<div key={key}>
					{renderGroup(group, groupIndex)}
					{items.map((item, itemIndex) => (
						<div key={item._id}>{renderItem(item, itemIndex, group, groupIndex, itemIndex)}</div>
					))}
				</div>
			))}
		</div>
	),
}));

jest.mock('../RoomList/RoomListRow', () => ({
	__esModule: true,
	default: ({ item, videoConfActions }: { item: SubscriptionWithRoom; videoConfActions?: unknown }) => (
		<div>{videoConfActions ? `${item.name} is ringing` : item.name}</div>
	),
}));

jest.mock('../hooks/useRingingCalls', () => ({
	useRingingCalls: () => new Map([['eng-backend', { acceptCall: () => undefined, rejectCall: () => undefined }]]),
}));

jest.mock('../hooks/useShortcutOpenMenu', () => ({
	useShortcutOpenMenu: () => () => undefined,
}));

jest.mock('../../lib/rooms/roomCoordinator', () => ({
	roomCoordinator: { openRouteLink: jest.fn() },
}));

const subscription = (overrides: Partial<SubscriptionWithRoom>) =>
	createFakeSubscription({ open: true, alert: false, unread: 0, userMentions: 0, groupMentions: 0, t: 'c', ...overrides });

const appRoot = mockAppRoot()
	.withSubscriptions([
		subscription({ rid: 'eng-main', name: 'engineering', fname: 'Engineering', teamId: 'eng', teamMain: true }),
		subscription({ rid: 'eng-backend', name: 'backend', fname: 'backend', teamId: 'eng', teamMain: false }),
		subscription({ rid: 'ops-main', name: 'operations', fname: 'Operations', teamId: 'ops', teamMain: true }),
	])
	.build();

afterEach(() => {
	useTeamsPanelStore.setState({ expandedTeams: [] });
	localStorage.clear();
});

it('should filter teams and rooms while the search is open, and list every team again when Esc closes it', async () => {
	render(<TeamsPanel />, { wrapper: appRoot });

	await userEvent.click(screen.getByRole('button', { name: 'Search_teams_and_rooms' }));
	await userEvent.type(screen.getByRole('textbox', { name: 'Search_teams_and_rooms' }), 'back');

	expect(screen.getByText(/backend/)).toBeInTheDocument();
	expect(screen.queryByText('Operations')).not.toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'Engineering' })).toHaveAttribute('aria-disabled', 'true');
	expect(screen.queryByRole('listitem', { name: /Collapse_group|Expand_group/ })).not.toBeInTheDocument();

	await userEvent.keyboard('{Escape}');

	expect(screen.queryByRole('textbox', { name: 'Search_teams_and_rooms' })).not.toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'Search_teams_and_rooms' })).toHaveFocus();
	expect(screen.getByText('Operations')).toBeInTheDocument();
	expect(screen.queryByText(/backend/)).not.toBeInTheDocument();
});

it('should list the rooms of a team once its header expands it, with the ringing call of a room on its row', async () => {
	render(<TeamsPanel />, { wrapper: appRoot });

	await userEvent.click(screen.getByText('Engineering'));

	expect(useTeamsPanelStore.getState().expandedTeams).toEqual(['eng']);
	expect(screen.getByText('backend is ringing')).toBeInTheDocument();
});

it('should move a team up with Cmd+Shift+ArrowUp on its header, and save the new order', async () => {
	const setPreferences = jest.fn();
	render(<TeamsPanel />, {
		wrapper: mockAppRoot()
			.withSubscriptions([
				subscription({ rid: 'eng-main', name: 'engineering', fname: 'Engineering', teamId: 'eng', teamMain: true }),
				subscription({ rid: 'ops-main', name: 'operations', fname: 'Operations', teamId: 'ops', teamMain: true }),
			])
			.withEndpoint('POST', '/v1/users.setPreferences', (params) => {
				setPreferences(params);
				return { user: { _id: 'user', settings: {} } };
			})
			.build(),
	});

	screen.getByRole('button', { name: 'Operations' }).focus();
	await userEvent.keyboard('{Meta>}{Shift>}{ArrowUp}{/Shift}{/Meta}');

	await waitFor(() => expect(setPreferences).toHaveBeenCalledWith({ data: { sidebarTeams: [{ _id: 'ops' }, { _id: 'eng' }] } }));
});
