import type { IRoom, Serialized } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { QueryClient } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import FakeRoomProvider from '../../../../../../tests/mocks/client/FakeRoomProvider';
import { createFakeRoom } from '../../../../../../tests/mocks/data';
import { roomsQueryKeys } from '../../../../../lib/queryKeys';
import AddUsers from './AddUsers';

jest.mock('../../../../../components/UserAutoCompleteMultiple', () => ({
	__esModule: true,
	default: ({ onChange, xmpp }: { onChange: (value: string[]) => void; xmpp?: boolean }) => (
		<>
			<button type='button' onClick={() => onChange(['carol'])}>
				Pick carol
			</button>
			{xmpp && <span>Accepts XMPP addresses</span>}
		</>
	),
}));

const room = JSON.parse(JSON.stringify(createFakeRoom({ _id: 'rid', t: 'c' }))) as Serialized<IRoom>;

const renderAddUsers = (invite: () => Promise<{ channel: Serialized<IRoom> }>) => {
	const queryClient = new QueryClient();
	const membership = roomsQueryKeys.isMember('rid', 'carol');
	queryClient.setQueryData(membership, { isMember: false });

	render(<AddUsers rid='rid' onClickBack={jest.fn()} reload={jest.fn()} />, {
		wrapper: mockAppRoot()
			.withQueryClient(queryClient)
			.withEndpoint('POST', '/v1/channels.invite', invite)
			.withEndpoint('GET', '/v1/rooms.bannedUsers', () => ({
				success: true as const,
				bannedUsers: [{ _id: 'carol-id', username: 'carol' }],
				count: 1,
				offset: 0,
				total: 1,
			}))
			.withEndpoint('POST', '/v1/rooms.unbanUser', () => null)
			.wrap((children) => <FakeRoomProvider roomOverrides={{ _id: 'rid', t: 'c' }}>{children}</FakeRoomProvider>)
			.build(),
	});

	return { isOutdated: () => queryClient.getQueryState(membership)?.isInvalidated };
};

it('should mark the added users membership as outdated', async () => {
	const { isOutdated } = renderAddUsers(async () => ({ channel: room }));

	await userEvent.click(screen.getByRole('button', { name: 'Pick carol' }));
	await userEvent.click(screen.getByRole('button', { name: 'Add_users' }));

	await waitFor(() => expect(isOutdated()).toBe(true));
});

it('should mark the membership as outdated when banned users are unbanned and added', async () => {
	const invite = jest.fn().mockRejectedValueOnce({ error: 'error-user-is-banned' }).mockResolvedValue({ channel: room });
	const { isOutdated } = renderAddUsers(invite);

	await userEvent.click(screen.getByRole('button', { name: 'Pick carol' }));
	await userEvent.click(screen.getByRole('button', { name: 'Add_users' }));

	await screen.findByText('User_is_banned');
	const modal = screen.getAllByRole('dialog').find((dialog) => within(dialog).queryByText('User_is_banned')) as HTMLElement;
	await userEvent.click(within(modal).getByRole('checkbox'));
	await userEvent.click(within(modal).getByRole('button', { name: 'Add_users' }));

	await waitFor(() => expect(isOutdated()).toBe(true));
});

describe('in a hosted XMPP room', () => {
	const renderInHostedRoom = (xmppEnabled: boolean) =>
		render(<AddUsers rid='rid' onClickBack={jest.fn()} reload={jest.fn()} />, {
			wrapper: mockAppRoot()
				.withSetting('XMPP_Server_Enabled', xmppEnabled)
				.wrap((children) => (
					<FakeRoomProvider
						roomOverrides={{
							_id: 'rid',
							t: 'c',
							xmppFederation: { version: 1, role: 'host-muc', muc: 'room@conference.example.com', origin: 'example.com' },
						}}
					>
						{children}
					</FakeRoomProvider>
				))
				.build(),
		});

	it('should accept XMPP addresses while the XMPP server is enabled', () => {
		renderInHostedRoom(true);

		expect(screen.getByText('Accepts XMPP addresses')).toBeInTheDocument();
	});

	it('should not accept XMPP addresses while the XMPP server is off or unlicensed', () => {
		renderInHostedRoom(false);

		expect(screen.getByRole('button', { name: 'Pick carol' })).toBeInTheDocument();
		expect(screen.queryByText('Accepts XMPP addresses')).not.toBeInTheDocument();
	});
});
