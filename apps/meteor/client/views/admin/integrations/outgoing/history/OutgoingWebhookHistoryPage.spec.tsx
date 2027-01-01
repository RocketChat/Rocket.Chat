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
			.withEndpoint('GET', '/v1/integrations.history', (params) => {
				expect(params.id).toBe('integration-1');
				return getHistory(params);
			})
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

	it('should coalesce inserts arriving during an active refetch into one follow-up refetch', async () => {
		let resolveRefetch: ((value: ReturnType<typeof makeHistoryResponse>) => void) | undefined;
		const refetchPromise = new Promise<ReturnType<typeof makeHistoryResponse>>((resolve) => {
			resolveRefetch = resolve;
		});

		const getHistory = jest
			.fn()
			.mockResolvedValueOnce(makeHistoryResponse(1))
			.mockReturnValueOnce(refetchPromise)
			.mockResolvedValueOnce(makeHistoryResponse(1));

		renderPage(getHistory);

		const clearButton = screen.getByRole('button', { name: 'Clear history' });

		await waitFor(() => {
			expect(clearButton).toBeEnabled();
			expect(streamCallback).toBeDefined();
		});

		// Trigger a refetch (e.g. another admin cleared history)
		act(() => {
			streamCallback?.({ type: 'removed' });
		});

		await waitFor(() => {
			expect(getHistory).toHaveBeenCalledTimes(2);
		});

		// Two inserts arrive while the refetch is still in flight
		act(() => {
			streamCallback?.({
				type: 'inserted',
				data: { _id: 'hist-2', event: 'sendMessage', _createdAt: new Date().toISOString() },
			});
			streamCallback?.({
				type: 'inserted',
				data: { _id: 'hist-3', event: 'sendMessage', _createdAt: new Date().toISOString() },
			});
		});

		// The stale refetch resolves with total: 0, which must trigger exactly one follow-up refetch
		await act(async () => {
			resolveRefetch?.(makeHistoryResponse(0));
		});

		await waitFor(() => {
			expect(getHistory).toHaveBeenCalledTimes(3);
			expect(clearButton).toBeEnabled();
		});
	});

	it('should keep tracking the newer refetch when an older overlapping refetch finishes first', async () => {
		let resolveRefetchA: ((value: ReturnType<typeof makeHistoryResponse>) => void) | undefined;
		let resolveRefetchB: ((value: ReturnType<typeof makeHistoryResponse>) => void) | undefined;

		const refetchAPromise = new Promise<ReturnType<typeof makeHistoryResponse>>((resolve) => {
			resolveRefetchA = resolve;
		});
		const refetchBPromise = new Promise<ReturnType<typeof makeHistoryResponse>>((resolve) => {
			resolveRefetchB = resolve;
		});

		const getHistory = jest
			.fn()
			.mockResolvedValueOnce(makeHistoryResponse(1))
			.mockReturnValueOnce(refetchAPromise)
			.mockReturnValueOnce(refetchBPromise)
			.mockResolvedValueOnce(makeHistoryResponse(1));

		renderPage(getHistory);

		const clearButton = screen.getByRole('button', { name: 'Clear history' });

		await waitFor(() => {
			expect(clearButton).toBeEnabled();
			expect(streamCallback).toBeDefined();
		});

		// Start refetch A
		act(() => {
			streamCallback?.({ type: 'removed' });
		});

		await waitFor(() => {
			expect(getHistory).toHaveBeenCalledTimes(2);
		});

		// Start refetch B before A finishes
		act(() => {
			streamCallback?.({ type: 'removed' });
		});

		await waitFor(() => {
			expect(getHistory).toHaveBeenCalledTimes(3);
		});

		// Refetch A finishes first — must NOT clear active tracking for refetch B
		await act(async () => {
			resolveRefetchA?.(makeHistoryResponse(0));
		});

		// An insert arrives while refetch B is still pending
		act(() => {
			streamCallback?.({
				type: 'inserted',
				data: { _id: 'hist-2', event: 'sendMessage', _createdAt: new Date().toISOString() },
			});
		});

		// Refetch B finishes with a stale total: 0 — must trigger a follow-up refetch
		await act(async () => {
			resolveRefetchB?.(makeHistoryResponse(0));
		});

		await waitFor(() => {
			expect(getHistory).toHaveBeenCalledTimes(4);
			expect(clearButton).toBeEnabled();
		});
	});
});
