import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import ModerationConsoleTable from './ModerationConsoleTable';

const mockReports = [
	{
		userId: 'user-1',
		username: 'john.doe',
		name: 'John Doe',
		message: 'Reported message',
		msgId: 'msg-1',
		roomIds: ['room-1'],
		ts: '2024-01-01T00:00:00.000Z',
		rooms: [{ _id: 'room-1', name: 'general', fname: 'General', t: 'c' as const }],
		count: 3,
		isUserDeleted: false,
	},
];

describe('ModerationConsoleTable', () => {
	it('should render loading state while fetching reports', () => {
		const getReports = jest.fn(() => new Promise<never>(() => undefined));

		render(<ModerationConsoleTable />, {
			wrapper: mockAppRoot().withEndpoint('GET', '/v1/moderation.reportsByUsers', getReports).build(),
		});

		expect(screen.getByRole('table')).toBeInTheDocument();
		expect(screen.queryByText('No_results_found')).not.toBeInTheDocument();
		expect(screen.queryByText('Something_went_wrong')).not.toBeInTheDocument();
	});

	it('should render empty state when there are no reports', async () => {
		const getReports = jest.fn(async () => ({
			reports: [],
			count: 0,
			offset: 0,
			total: 0,
		}));

		render(<ModerationConsoleTable />, {
			wrapper: mockAppRoot().withEndpoint('GET', '/v1/moderation.reportsByUsers', getReports).build(),
		});

		expect(await screen.findByText('No_results_found')).toBeInTheDocument();
	});

	it('should render reports when data is returned', async () => {
		const getReports = jest.fn(async () => ({
			reports: mockReports,
			count: 1,
			offset: 0,
			total: 1,
		}));

		render(<ModerationConsoleTable />, {
			wrapper: mockAppRoot().withEndpoint('GET', '/v1/moderation.reportsByUsers', getReports).build(),
		});

		expect(await screen.findByText('John Doe')).toBeInTheDocument();
		expect(screen.getByText('General')).toBeInTheDocument();
		expect(screen.getByText('3')).toBeInTheDocument();
	});

	it('should render error state and refetch when retry button is clicked', async () => {
		const getReports = jest
			.fn()
			.mockRejectedValueOnce(new Error('Failed to fetch reports'))
			.mockResolvedValueOnce({
				reports: mockReports,
				count: 1,
				offset: 0,
				total: 1,
			});

		render(<ModerationConsoleTable />, {
			wrapper: mockAppRoot().withEndpoint('GET', '/v1/moderation.reportsByUsers', getReports).build(),
		});

		expect(await screen.findByText('Something_went_wrong')).toBeInTheDocument();

		const retryButton = screen.getByRole('button', { name: 'Reload_page' });
		await userEvent.click(retryButton);

		await waitFor(() => expect(getReports).toHaveBeenCalledTimes(2));
		expect(await screen.findByText('John Doe')).toBeInTheDocument();
	});
});
