import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import OutgoingWebhookHistoryPage from './OutgoingWebhookHistoryPage';

const mockClearHistory = jest.fn();

jest.mock('../../../../../lib/SDKClient', () => ({
	sdk: {
		stream: jest.fn(() => ({ stop: jest.fn() })),
	},
}));

jest.mock('./HistoryContent', () => ({
	__esModule: true,
	default: () => <div data-testid='history-content' />,
}));

const renderPage = (total: number) => {
	const getHistory = jest.fn().mockResolvedValue({
		history: total > 0 ? [{ _id: 'hist-1', event: 'sendMessage', _createdAt: new Date().toISOString() }] : [],
		count: total,
		offset: 0,
		total,
		success: true,
	});

	mockClearHistory.mockResolvedValue({ success: true });

	return render(<OutgoingWebhookHistoryPage />, {
		wrapper: mockAppRoot()
			.withRouteParameter('id', 'integration-1')
			.withEndpoint('GET', '/v1/integrations.history', getHistory)
			.withEndpoint('POST', '/v1/integrations.clearHistory', mockClearHistory)
			.withTranslations('en', 'core', {
				clear_history: 'Clear history',
				Integration_Outgoing_WebHook_History: 'Outgoing WebHook integration history',
				Integration_Outgoing_WebHook_No_History: 'This outgoing webhook integration has yet to have any history recorded.',
				Integration_History_Cleared: 'Integration history cleared',
			})
			.build(),
	});
};

describe('OutgoingWebhookHistoryPage', () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	it('should disable the Clear history button when there is no history', async () => {
		renderPage(0);

		await waitFor(() => {
			expect(screen.getByText('This outgoing webhook integration has yet to have any history recorded.')).toBeInTheDocument();
		});

		expect(screen.getByRole('button', { name: 'Clear history' })).toBeDisabled();
	});

	it('should enable the Clear history button when history exists on initial load and clear it on click', async () => {
		renderPage(1);

		const clearButton = screen.getByRole('button', { name: 'Clear history' });

		await waitFor(() => {
			expect(clearButton).toBeEnabled();
		});

		await userEvent.click(clearButton);

		await waitFor(() => {
			expect(mockClearHistory).toHaveBeenCalledWith({ integrationId: 'integration-1' });
		});
	});
});
