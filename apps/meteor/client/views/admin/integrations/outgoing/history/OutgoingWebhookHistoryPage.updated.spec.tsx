import type { IIntegrationHistory } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, screen, waitFor } from '@testing-library/react';

import OutgoingWebhookHistoryPage from './OutgoingWebhookHistoryPage';

let streamCallback: ((event: { type: 'updated'; id: string; diff: Partial<IIntegrationHistory> }) => void) | undefined;

jest.mock('../../../../../lib/SDKClient', () => ({
	sdk: {
		stream: jest.fn((_name: string, _args: unknown[], callback: typeof streamCallback) => {
			streamCallback = callback;
			return { stop: jest.fn() };
		}),
	},
}));

jest.mock('./HistoryContent', () => ({
	__esModule: true,
	default: ({ data }: { data: IIntegrationHistory[] }) => (
		<ul>
			{data.map((item) => (
				<li key={item._id}>{`${item._id}:${item.step}`}</li>
			))}
		</ul>
	),
}));

describe('OutgoingWebhookHistoryPage updated stream events', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		streamCallback = undefined;
	});

	it('should match updated stream events by history entry id without mutating the cached entry', async () => {
		const initialEntry = {
			_id: 'hist-1',
			step: 'start-execute-trigger-url',
			_createdAt: new Date().toISOString(),
		};

		const getHistory = jest.fn().mockResolvedValue({
			history: [initialEntry],
			count: 1,
			offset: 0,
			total: 1,
			success: true,
		});

		render(<OutgoingWebhookHistoryPage />, {
			wrapper: mockAppRoot()
				.withRouteParameter('id', 'integration-1')
				.withEndpoint('GET', '/v1/integrations.history', getHistory)
				.withEndpoint('POST', '/v1/integrations.clearHistory', jest.fn().mockResolvedValue({ success: true }))
				.withTranslations('en', 'core', {
					clear_history: 'Clear history',
					Integration_Outgoing_WebHook_History: 'Outgoing WebHook integration history',
					Integration_Outgoing_WebHook_No_History: 'This outgoing webhook integration has yet to have any history recorded.',
				})
				.build(),
		});

		await waitFor(() => {
			expect(screen.getByText('hist-1:start-execute-trigger-url')).toBeInTheDocument();
			expect(streamCallback).toBeDefined();
		});

		act(() => {
			streamCallback?.({
				type: 'updated',
				id: 'hist-1',
				diff: { step: 'after-http-call' },
			});
		});

		await waitFor(() => {
			expect(screen.getByText('hist-1:after-http-call')).toBeInTheDocument();
		});

		expect(initialEntry.step).toBe('start-execute-trigger-url');
	});
});
