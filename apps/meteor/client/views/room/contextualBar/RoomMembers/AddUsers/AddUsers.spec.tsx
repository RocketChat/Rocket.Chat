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
		dispatchToastMessage = jest.fn(),
	}: {
		getBannedUsers?: (params: { offset?: number; count?: number }) => ReturnType<typeof bannedUsersPage>;
		unbanUser?: () => null;
		dispatchToastMessage?: jest.Mock;
	} = {},
) => {
	const queryClient = new QueryClient();
	const membership = roomsQueryKeys.isMember('rid', 'carol');
	queryClient.setQueryData(membership, { isMember: false });

	render(<AddUsers rid='rid' onClickBack={jest.fn()} reload={jest.fn()} />, {
		wrapper: mockAppRoot()
			.withQueryClient(queryClient)
			.withToastMessageDispatch(dispatchToastMessage)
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

it('should request the largest page of bans to keep the number of lookup requests low', async () => {
	const getBannedUsers = jest.fn(onlyCarolBanned);
	const invite = jest.fn().mockRejectedValueOnce({ errorType: 'error-user-is-banned' });
	renderAddUsers(invite, { getBannedUsers });

	await openUnbanModal();

	expect(getBannedUsers).toHaveBeenCalledWith(expect.objectContaining({ count: 100 }));
});

it('should show an error when looking up the banned users fails', async () => {
	const lookupError = new Error('Too many requests');
	const getBannedUsers = jest.fn(() => {
		throw lookupError;
	});
	const invite = jest.fn().mockRejectedValueOnce({ errorType: 'error-user-is-banned' });
	const dispatchToastMessage = jest.fn();
	renderAddUsers(invite, { getBannedUsers, dispatchToastMessage });

	await userEvent.click(screen.getByRole('button', { name: 'Pick carol' }));
	await userEvent.click(screen.getByRole('button', { name: 'Add_users' }));

	await waitFor(() => expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: lookupError }));
	expect(screen.queryByText('User_is_banned')).not.toBeInTheDocument();
});
