import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook, waitFor } from '@testing-library/react';

import { createFakeSubscription } from '../../../../tests/mocks/data';
import { LegacyRoomManager } from '../../../lib/LegacyRoomManager';
import { useMarkAsUnreadMutation } from './useMarkAsUnreadMutation';

jest.mock('../../../lib/LegacyRoomManager', () => ({ LegacyRoomManager: { closeByRid: jest.fn() } }));

it('closes the room by its id, as a direct message is not opened by its name', async () => {
	const { result } = renderHook(() => useMarkAsUnreadMutation(), {
		wrapper: mockAppRoot()
			.withEndpoint('POST', '/v1/subscriptions.unread', () => null as any)
			.build(),
	});

	result.current.mutate({ roomId: 'dm-id', subscription: createFakeSubscription({ t: 'd', rid: 'dm-id', name: 'grace' }) });

	await waitFor(() => expect(LegacyRoomManager.closeByRid).toHaveBeenCalledWith('dm-id'));
});
