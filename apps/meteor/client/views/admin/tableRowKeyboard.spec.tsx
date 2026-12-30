import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';

import CustomEmoji from './customEmoji/CustomEmoji';
import CustomSoundRow from './customSounds/CustomSoundsTable/CustomSoundRow';
import CustomUserStatusRow from './customUserStatus/CustomUserStatusTable/CustomUserStatusRow';
import EmailInboxTable from './emailInbox/EmailInboxTable';
import IntegrationRow from './integrations/IntegrationRow';
import OAuthAppsTable from './oauthApps/OAuthAppsTable';
import RoomRow from './rooms/RoomRow';

jest.mock('../../lib/rooms/roomCoordinator', () => ({
	roomCoordinator: {
		getRoomName: (_type: string, room: { name: string }) => room.name,
		getRoomDirectives: () => ({}),
	},
}));

const date = '2024-01-01T00:00:00.000Z';
const open = jest.fn();
const sendTestEmail = jest.fn(async () => ({ _id: 'row-id' }));

const inTable = (row: ReactElement) => (
	<table>
		<tbody>{row}</tbody>
	</table>
);

const tables: [name: string, table: ReactElement, role?: string][] = [
	['rooms', inTable(<RoomRow room={{ _id: 'row-id', t: 'c', name: 'row-name', usersCount: 1, msgs: 0, ts: date } as any} />)],
	[
		'integrations',
		inTable(
			<IntegrationRow
				integration={
					{ _id: 'row-id', name: 'row-name', type: 'webhook-incoming', username: 'bot', channel: ['#general'], _createdAt: date } as any
				}
				isMobile={false}
				onClick={() => open}
			/>,
		),
	],
	[
		'user statuses',
		inTable(<CustomUserStatusRow status={{ _id: 'row-id', name: 'row-name', statusType: 'busy' } as any} onClick={open} />),
		'row',
	],
	['sounds', inTable(<CustomSoundRow sound={{ _id: 'row-id', name: 'row-name' }} onClick={() => open} />)],
	['emoji', <CustomEmoji key='emoji' reload={{ current: jest.fn() }} onClick={() => open} />],
	['email inboxes', <EmailInboxTable key='email' />],
	['OAuth apps', <OAuthAppsTable key='oauth' />],
];

const renderWithRowFocused = async (table: ReactElement, role = 'link') => {
	render(table, {
		wrapper: mockAppRoot()
			.withRouter({ navigate: open })
			.withEndpoint('GET', '/v1/emoji-custom.all', () => ({
				emojis: [{ _id: 'row-id', name: 'row-name', aliases: [], extension: 'png', _updatedAt: date, etag: 'etag' }],
				count: 1,
				offset: 0,
				total: 1,
			}))
			.withEndpoint(
				'GET',
				'/v1/email-inbox.list',
				() =>
					({
						emailInboxes: [{ _id: 'row-id', name: 'row-name', email: 'inbox@example.com', active: true }],
						count: 1,
						offset: 0,
						total: 1,
					}) as any,
			)
			.withEndpoint(
				'GET',
				'/v1/oauth-apps.list',
				() => ({ oauthApps: [{ _id: 'row-id', name: 'row-name', _createdAt: date, _createdBy: { username: 'admin' } }] }) as any,
			)
			.withEndpoint('POST', '/v1/email-inbox.send-test/:_id', sendTestEmail as any)
			.build(),
	});

	const row = await screen.findByRole(role, { name: /row-name/ });
	act(() => row.focus());
	expect(row).toHaveFocus();
};

beforeEach(() => jest.clearAllMocks());

describe.each(tables)('%s table row', (_name, table, role) => {
	it('can be passed with the keyboard without opening', async () => {
		await renderWithRowFocused(table, role);

		await userEvent.keyboard('{Shift}{ArrowDown}{Escape}a');
		await userEvent.tab();

		expect(screen.getByRole(role ?? 'link', { name: /row-name/ })).not.toHaveFocus();
		expect(open).not.toHaveBeenCalled();
	});

	it.each(['{Enter}', ' '])('opens with the key "%s"', async (key) => {
		await renderWithRowFocused(table, role);

		await userEvent.keyboard(key);

		expect(open).toHaveBeenCalledTimes(1);
	});
});

it('plays a sound from the keyboard without opening its row', async () => {
	await renderWithRowFocused(inTable(<CustomSoundRow sound={{ _id: 'row-id', name: 'row-name' }} onClick={() => open} />));

	await userEvent.tab();
	expect(screen.getByRole('button', { name: 'Play' })).toHaveFocus();
	await userEvent.keyboard('{Enter}');

	expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
	expect(open).not.toHaveBeenCalled();
});

it('sends a test email from the keyboard without opening the inbox', async () => {
	await renderWithRowFocused(<EmailInboxTable />);

	await userEvent.tab();
	expect(screen.getByRole('button', { name: 'Send_Test_Email' })).toHaveFocus();
	await userEvent.keyboard('{Enter}');

	expect(sendTestEmail).toHaveBeenCalledTimes(1);
	expect(open).not.toHaveBeenCalled();
});
