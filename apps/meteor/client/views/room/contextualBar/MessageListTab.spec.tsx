import type { IMessage } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { UseQueryResult } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';

import { createFakeRoom } from '../../../../tests/mocks/data';
import MessageListTab from './MessageListTab';

const fakeRoom = createFakeRoom({ t: 'c' });

jest.mock('../../../components/message/variants/RoomMessage', () => () => null);
jest.mock('../../../components/message/variants/SystemMessage', () => () => null);
jest.mock('../MessageList/providers/MessageListProvider', () => () => null);
jest.mock('../contexts/RoomContext', () => ({
	useRoom: () => fakeRoom,
	useRoomSubscription: () => fakeRoom,
}));

jest.mock('../../../../lib/i18n', () => ({
	t: (key: string) => key,
}));

const renderTab = (queryResult: Partial<UseQueryResult<IMessage[]>>) =>
	render(
		<MessageListTab
			iconName='pin'
			title='Pinned_Messages'
			emptyResultMessage='No_pinned_messages'
			context='pinned'
			queryResult={queryResult as UseQueryResult<IMessage[]>}
		/>,
		{ wrapper: mockAppRoot().withRoom(fakeRoom).build() },
	);

describe('MessageListTab', () => {
	it('should display an error message when the request fails', () => {
		renderTab({
			isLoading: false,
			isSuccess: false,
			error: { success: false, error: 'error-not-allowed', errorType: 'error-not-allowed' } as unknown as Error,
		});

		expect(screen.getByText('Something_went_wrong')).toBeInTheDocument();
		expect(screen.getByText('error-not-allowed')).toBeInTheDocument();
		expect(screen.queryByText('No_pinned_messages')).not.toBeInTheDocument();
	});

	it('should display the empty message when there are no messages', () => {
		renderTab({ isLoading: false, isSuccess: true, error: null, data: [] });

		expect(screen.getByText('No_pinned_messages')).toBeInTheDocument();
		expect(screen.queryByText('Something_went_wrong')).not.toBeInTheDocument();
	});
});
