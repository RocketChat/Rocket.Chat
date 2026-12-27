import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import CustomUserStatusTable from './CustomUserStatusTable';

const createStatuses = (count: number, start = 0) =>
	Array.from({ length: count }, (_, index) => ({
		_id: `status-${start + index}`,
		name: `Status ${start + index + 1}`,
		statusType: 'online',
		_updatedAt: new Date().toISOString(),
	}));

describe('CustomUserStatusTable', () => {
	const mockReload = { current: jest.fn() };
	const mockOnClick = jest.fn();

	beforeEach(() => {
		jest.clearAllMocks();
	});

	it('uses total count for pagination and requests page 2 when navigating', async () => {
		const user = userEvent.setup();
		const listEndpoint = jest.fn(async ({ offset = 0 }) => ({
			statuses: createStatuses(offset === 0 ? 25 : 5, offset),
			count: offset === 0 ? 25 : 5,
			offset,
			total: 30,
			success: true,
		}));

		render(<CustomUserStatusTable reload={mockReload} onClick={mockOnClick} />, {
			wrapper: mockAppRoot().withEndpoint('GET', '/v1/custom-user-status.list', listEndpoint).build(),
		});

		await waitFor(() => {
			expect(screen.getByText('Status 1')).toBeInTheDocument();
		});

		await user.click(screen.getByRole('button', { name: 'Page 2' }));

		await waitFor(() => {
			expect(listEndpoint).toHaveBeenCalledWith(
				expect.objectContaining({
					offset: 25,
					count: 25,
				}),
			);
			expect(screen.getByText('Status 26')).toBeInTheDocument();
		});
	});

	it('sends raw search text without double-escaping regex characters and resets to page 1', async () => {
		jest.useFakeTimers();

		try {
			const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
			const listEndpoint = jest.fn(async ({ name = '', offset = 0 }) => {
				if (name === 'brb.') {
					return {
						statuses: [{ _id: 'brb-dot', name: 'brb.', statusType: 'away', _updatedAt: new Date().toISOString() }],
						count: 1,
						offset,
						total: 1,
						success: true,
					};
				}

				const pageCount = offset === 0 ? 25 : 5;
				return {
					statuses: createStatuses(pageCount, offset),
					count: pageCount,
					offset,
					total: 30,
					success: true,
				};
			});

			render(<CustomUserStatusTable reload={mockReload} onClick={mockOnClick} />, {
				wrapper: mockAppRoot().withEndpoint('GET', '/v1/custom-user-status.list', listEndpoint).build(),
			});

			await waitFor(() => {
				expect(screen.getByText('Status 1')).toBeInTheDocument();
			});

			await user.click(screen.getByRole('button', { name: 'Page 2' }));

			await waitFor(() => {
				expect(screen.getByText('Status 26')).toBeInTheDocument();
			});

			const searchInput = screen.getByPlaceholderText('Search');
			await user.type(searchInput, 'brb.');

			act(() => {
				jest.advanceTimersByTime(500);
			});

			await waitFor(() => {
				expect(listEndpoint).toHaveBeenLastCalledWith(
					expect.objectContaining({
						name: 'brb.',
						offset: 0,
					}),
				);
				expect(screen.getByText('brb.')).toBeInTheDocument();
			});
		} finally {
			jest.useRealTimers();
		}
	});

	it('resets pagination to page 1 when sort changes', async () => {
		const user = userEvent.setup();
		const listEndpoint = jest.fn(async ({ offset = 0 }) => ({
			statuses: createStatuses(offset === 0 ? 25 : 5, offset),
			count: offset === 0 ? 25 : 5,
			offset,
			total: 30,
			success: true,
		}));

		render(<CustomUserStatusTable reload={mockReload} onClick={mockOnClick} />, {
			wrapper: mockAppRoot().withEndpoint('GET', '/v1/custom-user-status.list', listEndpoint).build(),
		});

		await waitFor(() => {
			expect(screen.getByText('Status 1')).toBeInTheDocument();
		});

		await user.click(screen.getByRole('button', { name: 'Page 2' }));

		await waitFor(() => {
			expect(screen.getByText('Status 26')).toBeInTheDocument();
		});

		await user.click(screen.getByText('Presence'));

		await waitFor(() => {
			expect(listEndpoint).toHaveBeenLastCalledWith(
				expect.objectContaining({
					offset: 0,
					sort: '{ "statusType": 1 }',
				}),
			);
		});
	});

	it('keeps search input mounted when no results match', async () => {
		const listEndpoint = jest.fn(async () => ({
			statuses: [],
			count: 0,
			offset: 0,
			total: 0,
			success: true,
		}));

		render(<CustomUserStatusTable reload={mockReload} onClick={mockOnClick} />, {
			wrapper: mockAppRoot().withEndpoint('GET', '/v1/custom-user-status.list', listEndpoint).build(),
		});

		await waitFor(() => {
			expect(screen.getByText('No_results_found')).toBeInTheDocument();
		});

		expect(screen.getByPlaceholderText('Search')).toBeInTheDocument();
	});

	it('falls back to the last valid page when current offset exceeds total after deletion', async () => {
		const user = userEvent.setup();
		let total = 26;
		const listEndpoint = jest.fn(async ({ offset = 0 }) => {
			const remaining = Math.max(0, total - offset);
			const count = Math.min(25, remaining);
			return {
				statuses: createStatuses(count, offset),
				count,
				offset,
				total,
				success: true,
			};
		});

		render(<CustomUserStatusTable reload={mockReload} onClick={mockOnClick} />, {
			wrapper: mockAppRoot().withEndpoint('GET', '/v1/custom-user-status.list', listEndpoint).build(),
		});

		await waitFor(() => {
			expect(screen.getByText('Status 1')).toBeInTheDocument();
		});

		await user.click(screen.getByRole('button', { name: 'Page 2' }));

		await waitFor(() => {
			expect(screen.getByText('Status 26')).toBeInTheDocument();
		});

		total = 25;
		act(() => {
			mockReload.current();
		});

		await waitFor(() => {
			expect(listEndpoint).toHaveBeenLastCalledWith(
				expect.objectContaining({
					offset: 0,
				}),
			);
			expect(screen.getByText('Status 1')).toBeInTheDocument();
		});
	});
});
