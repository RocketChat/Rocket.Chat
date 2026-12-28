import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import OutgoingWebhookHistoryPage from './OutgoingWebhookHistoryPage';

const mockClearHistory = jest.fn();
const mockStop = jest.fn();
let streamCallback: ((event: { type: string; data?: Record<string, unknown> }) => void) | undefined;

jest.mock('../../../../../lib/SDKClient', () => ({
	sdk: {
		stream: jest.fn((_name: string, _args: unknown[], callback: typeof streamCallback) => {
			streamCallback = callback;
			return { stop: mockStop };
		}),
	},
}));

jest.mock('./HistoryContent', () => ({
	__esModule: true,
	default: () => <div data-testid='history-content' />,
}));

const makeHistoryResponse = (total: number) => ({
	history: total > 0 ? [{ _id: 'hist-1', event: 'sendMessage', _createdAt: new Date().toISOString() }] : [],
	count: total,
	offset: 0,
	total,
	success: true,
});

const renderPage = (getHistory: jest.Mock) => {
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
		streamCallback = undefined;
	});

	it('should disable the Clear history button when there is no history', async () => {
		const getHistory = jest.fn().mockResolvedValue(makeHistoryResponse(0));
		renderPage(getHistory);

		await waitFor(() => {
			expect(screen.getByText('This outgoing webhook integration has yet to have any history recorded.')).toBeInTheDocument();
		});

		expect(screen.getByRole('button', { name: 'Clear history' })).toBeDisabled();
	});

	it('should enable Clear history when history exists, refetch and disable after clearing, and keep stream subscribed', async () => {
		const getHistory = jest.fn().mockResolvedValueOnce(makeHistoryResponse(1)).mockResolvedValueOnce(makeHistoryResponse(0));

		renderPage(getHistory);

		const clearButton = screen.getByRole('button', { name: 'Clear history' });

		await waitFor(() => {
			expect(clearButton).toBeEnabled();
		});

		await waitFor(() => {
			expect(streamCallback).toBeDefined();
		});

		await userEvent.click(clearButton);

		await waitFor(() => {
			expect(mockClearHistory).toHaveBeenCalledWith({ integrationId: 'integration-1' });
			expect(getHistory).toHaveBeenCalledTimes(2);
			expect(clearButton).toBeDisabled();
		});

		expect(mockStop).not.toHaveBeenCalled();

		act(() => {
			streamCallback?.({
				type: 'inserted',
				data: { _id: 'hist-2', event: 'sendMessage', _createdAt: new Date().toISOString() },
			});
		});

		await waitFor(() => {
			expect(clearButton).toBeEnabled();
		});
	});
});
