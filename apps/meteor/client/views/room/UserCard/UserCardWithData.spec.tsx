import { mockAppRoot } from '@rocket.chat/mock-providers';
import { QueryClient } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';

import UserCardWithData from './UserCardWithData';
import { roomsQueryKeys } from '../../../lib/queryKeys';

jest.mock('../hooks/useUserInfoActions', () => ({
	useUserInfoActions: () => ({ actions: [], menuActions: undefined }),
}));

afterEach(() => {
	jest.restoreAllMocks();
});

const setup = () => {
	const queryClient = new QueryClient();
	const usersInfo = jest.fn().mockResolvedValue({ user: { _id: 'uid', username: 'john.doe', name: 'John Doe', roles: ['user'] } });
	const isMember = jest.fn().mockResolvedValue({ isMember: true });
	const roomRoles = jest.fn().mockResolvedValue({ roles: [] });

	const wrapper = mockAppRoot()
		.withQueryClient(queryClient)
		.withJohnDoe()
		.withSetting('UI_Use_Real_Name', true)
		.withEndpoint('GET', '/v1/users.info', usersInfo)
		.withEndpoint('GET', '/v1/rooms.isMember', isMember)
		.withEndpoint('GET', '/v1/rooms.roles', roomRoles)
		.build();

	const card = <UserCardWithData username='john.doe' rid='rid' onOpenUserInfo={jest.fn()} onClose={jest.fn()} />;

	return { queryClient, usersInfo, isMember, roomRoles, wrapper, card };
};

it('should not request the user again when the card opens a second time', async () => {
	const { usersInfo, isMember, roomRoles, wrapper, card } = setup();

	const { unmount } = render(card, { wrapper });
	expect(await screen.findByText('John Doe')).toBeInTheDocument();
	unmount();

	render(card, { wrapper });
	expect(await screen.findByText('John Doe')).toBeInTheDocument();

	expect(usersInfo).toHaveBeenCalledTimes(1);
	expect(isMember).toHaveBeenCalledTimes(1);
	expect(roomRoles).toHaveBeenCalledTimes(1);
});

it('should request the user again when the card opens after 10 seconds', async () => {
	const { usersInfo, isMember, roomRoles, wrapper, card } = setup();

	const { unmount } = render(card, { wrapper });
	expect(await screen.findByText('John Doe')).toBeInTheDocument();
	unmount();

	const later = Date.now() + 10_001;
	jest.spyOn(Date, 'now').mockReturnValue(later);
	render(card, { wrapper });

	await waitFor(() => expect(usersInfo).toHaveBeenCalledTimes(2));
	await waitFor(() => expect(isMember).toHaveBeenCalledTimes(2));
	await waitFor(() => expect(roomRoles).toHaveBeenCalledTimes(2));
});

it('should check the membership again when the room members change', async () => {
	const { queryClient, isMember, wrapper, card } = setup();

	render(card, { wrapper });
	expect(await screen.findByText('John Doe')).toBeInTheDocument();

	await act(() => queryClient.invalidateQueries({ queryKey: [...roomsQueryKeys.room('rid'), 'members'] }));

	await waitFor(() => expect(isMember).toHaveBeenCalledTimes(2));
});
