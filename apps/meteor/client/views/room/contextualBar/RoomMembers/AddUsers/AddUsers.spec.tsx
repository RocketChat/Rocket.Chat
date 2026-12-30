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
	default: ({ onChange }: { onChange: (value: string[]) => void }) => (
		<button type='button' onClick={() => onChange(['carol'])}>
			Pick carol
		</button>
	),
}));

const room = JSON.parse(JSON.stringify(createFakeRoom({ _id: 'rid', t: 'c' }))) as Serialized<IRoom>;

const bannedUsersPage = (bannedUsers: { _id: string; username: string }[], offset: number, total: number) => ({
	success: true as const,
	bannedUsers,
	count: bannedUsers.length,
	offset,
	total,
});

const onlyCarolBanned = () => bannedUsersPage([{ _id: 'carol-id', username: 'carol' }], 0, 1);

const renderAddUsers = (
	invite: () => Promise<{ channel: Serialized<IRoom> }>,
	{
		getBannedUsers = onlyCarolBanned,
		unbanUser = () => null,
	}: {
		getBannedUsers?: (params: { offset?: number }) => ReturnType<typeof bannedUsersPage>;
		unbanUser?: () => null;
	} = {},
) => {
	const queryClient = new QueryClient();
	const membership = roomsQueryKeys.isMember('rid', 'carol');
	queryClient.setQueryData(membership, { isMember: false });

	render(<AddUsers rid='rid' onClickBack={jest.fn()} reload={jest.fn()} />, {
		wrapper: mockAppRoot()
			.withQueryClient(queryClient)
			.withEndpoint('POST', '/v1/channels.invite', invite)
			.withEndpoint('GET', '/v1/rooms.bannedUsers', getBannedUsers)
			.withEndpoint('POST', '/v1/rooms.unbanUser', unbanUser)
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
	const invite = jest.fn().mockRejectedValueOnce({ errorType: 'error-user-is-banned' }).mockResolvedValue({ channel: room });
	const { isOutdated } = renderAddUsers(invite);

	await userEvent.click(screen.getByRole('button', { name: 'Pick carol' }));
	await userEvent.click(screen.getByRole('button', { name: 'Add_users' }));

	expect(await screen.findByText('User_is_banned')).toBeInTheDocument();
	const modal = screen.getAllByRole('dialog').find((dialog) => within(dialog).queryByText('User_is_banned')) as HTMLElement;
	await userEvent.click(within(modal).getByRole('checkbox'));
	await userEvent.click(within(modal).getByRole('button', { name: 'Add_users' }));

	await waitFor(() => expect(isOutdated()).toBe(true));
});

const openUnbanModal = async () => {
	await userEvent.click(screen.getByRole('button', { name: 'Pick carol' }));
	await userEvent.click(screen.getByRole('button', { name: 'Add_users' }));

	expect(await screen.findByText('User_is_banned')).toBeInTheDocument();
	return screen.getAllByRole('dialog').find((dialog) => within(dialog).queryByText('User_is_banned')) as HTMLElement;
};

it('should offer to unban a banned user listed after the first page of bans', async () => {
	const others = Array.from({ length: 50 }, (_, i) => ({ _id: `user-${i}`, username: `user${i}` }));
	const getBannedUsers = jest.fn(({ offset = 0 }: { offset?: number }) =>
		offset === 0 ? bannedUsersPage(others, 0, 51) : bannedUsersPage([{ _id: 'carol-id', username: 'carol' }], 50, 51),
	);
	const invite = jest.fn().mockRejectedValueOnce({ errorType: 'error-user-is-banned' }).mockResolvedValue({ channel: room });
	renderAddUsers(invite, { getBannedUsers });

	const modal = await openUnbanModal();

	expect(modal).toBeInTheDocument();
	expect(getBannedUsers).toHaveBeenCalledWith(expect.objectContaining({ offset: 50 }));
});

it('should not unban a user again when retrying after the invite failed', async () => {
	const invite = jest
		.fn()
		.mockRejectedValueOnce({ errorType: 'error-user-is-banned' })
		.mockRejectedValueOnce(new Error('Invite failed'))
		.mockResolvedValue({ channel: room });
	const unbanUser = jest.fn(() => null);
	const { isOutdated } = renderAddUsers(invite, { unbanUser });

	const modal = await openUnbanModal();
	await userEvent.click(within(modal).getByRole('checkbox'));
	await userEvent.click(within(modal).getByRole('button', { name: 'Add_users' }));

	expect(await within(modal).findByText('Invite failed')).toBeInTheDocument();

	await userEvent.click(within(modal).getByRole('button', { name: 'Add_users' }));

	await waitFor(() => expect(isOutdated()).toBe(true));
	expect(unbanUser).toHaveBeenCalledTimes(1);
});
