import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import HistoryItem from './HistoryItem';
import type { HistoryItemProps } from './HistoryItem';

const data = {
	_id: 'history-id', event: 'sendMessage',
	_createdAt: '2026-01-01T00:00:00.000Z',
	_updatedAt: '2026-01-01T00:00:00.000Z',
	integration: { _id: 'integration-id' },
} as unknown as HistoryItemProps['data'];

describe('HistoryItem', () => {
	it('should show an error toast when replay fails', async () => {
		const error = new Error('Failed to fetch');
		const dispatchToast = jest.fn();

		render(<HistoryItem data={data} />, {
			wrapper: mockAppRoot()
				.withEndpoint('POST', '/v1/integrations.replayOutgoing', () => {
					return Promise.reject(error);
				})
				.withToastMessageDispatch(dispatchToast)
				.build(),
		});

		await userEvent.click(screen.getByRole('button', { name: 'Replay' }));

		await waitFor(() => expect(dispatchToast).toHaveBeenCalledWith({ type: 'error', message: error }));
	});
});
