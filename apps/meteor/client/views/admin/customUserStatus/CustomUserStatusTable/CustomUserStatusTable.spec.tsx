import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import CustomUserStatusTable from './CustomUserStatusTable';

const mockStatuses = [
	{
		_id: 'status-1',
		name: 'In a meeting',
		statusType: 'busy',
		_updatedAt: '2024-01-01T00:00:00.000Z',
	},
];

describe('CustomUserStatusTable', () => {
	it('should render loading state while fetching statuses', () => {
		const getStatuses = jest.fn(() => new Promise<never>(() => undefined));
		const reload = { current: jest.fn() };

		render(<CustomUserStatusTable reload={reload} onClick={jest.fn()} />, {
			wrapper: mockAppRoot().withEndpoint('GET', '/v1/custom-user-status.list', getStatuses).build(),
		});

		expect(screen.getByRole('table')).toBeInTheDocument();
		expect(screen.queryByText('No_results_found')).not.toBeInTheDocument();
		expect(screen.queryByText('Something_went_wrong')).not.toBeInTheDocument();
	});

	it('should render empty state when there are no statuses', async () => {
		const getStatuses = jest.fn(async () => ({
			statuses: [],
			count: 0,
			offset: 0,
			total: 0,
		}));
		const reload = { current: jest.fn() };

		render(<CustomUserStatusTable reload={reload} onClick={jest.fn()} />, {
			wrapper: mockAppRoot().withEndpoint('GET', '/v1/custom-user-status.list', getStatuses).build(),
		});

		expect(await screen.findByText('No_results_found')).toBeInTheDocument();
	});

	it('should render statuses and call onClick when a row is clicked', async () => {
		const getStatuses = jest.fn(async () => ({
			statuses: mockStatuses,
			count: 1,
			offset: 0,
			total: 1,
		}));
		const reload = { current: jest.fn() };
		const onClick = jest.fn();

		render(<CustomUserStatusTable reload={reload} onClick={onClick} />, {
			wrapper: mockAppRoot().withEndpoint('GET', '/v1/custom-user-status.list', getStatuses).build(),
		});

		const statusName = await screen.findByText('In a meeting');
		expect(statusName).toBeInTheDocument();
		expect(screen.getByText('busy')).toBeInTheDocument();

		await userEvent.click(statusName);
		expect(onClick).toHaveBeenCalledWith('status-1');
	});

	it('should render error state and refetch when retry button is clicked', async () => {
		const getStatuses = jest
			.fn()
			.mockRejectedValueOnce(new Error('Failed to fetch custom user statuses'))
			.mockResolvedValueOnce({
				statuses: mockStatuses,
				count: 1,
				offset: 0,
				total: 1,
			});
		const reload = { current: jest.fn() };

		render(<CustomUserStatusTable reload={reload} onClick={jest.fn()} />, {
			wrapper: mockAppRoot().withEndpoint('GET', '/v1/custom-user-status.list', getStatuses).build(),
		});

		expect(await screen.findByText('Something_went_wrong')).toBeInTheDocument();

		const retryButton = screen.getByRole('button', { name: 'Reload_page' });
		await userEvent.click(retryButton);

		await waitFor(() => expect(getStatuses).toHaveBeenCalledTimes(2));
		expect(await screen.findByText('In a meeting')).toBeInTheDocument();
	});
});
