import { mockAppRoot } from '@rocket.chat/mock-providers';
import { QueryClient } from '@tanstack/react-query';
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

	it('keeps loaded statuses and pagination visible when a background refetch fails', async () => {
		const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
		let shouldFail = false;
		const listEndpoint = jest.fn(async ({ offset = 0 }) => {
			if (shouldFail) {
				throw new Error('Network error');
			}

			return {
				statuses: createStatuses(offset === 0 ? 25 : 5, offset),
				count: offset === 0 ? 25 : 5,
				offset,
				total: 30,
				success: true,
			};
		});

		render(<CustomUserStatusTable reload={mockReload} onClick={mockOnClick} />, {
			wrapper: mockAppRoot().withQueryClient(queryClient).withEndpoint('GET', '/v1/custom-user-status.list', listEndpoint).build(),
		});

		await waitFor(() => {
			expect(screen.getByText('Status 1')).toBeInTheDocument();
			expect(screen.getByRole('button', { name: 'Page 2' })).toBeInTheDocument();
		});

		shouldFail = true;
		act(() => {
			mockReload.current();
		});

		await waitFor(() => {
			expect(listEndpoint).toHaveBeenCalledTimes(2);
			expect(
				queryClient
					.getQueryCache()
					.getAll()
					.some((query) => query.state.status === 'error' && query.state.fetchStatus === 'idle'),
			).toBe(true);
		});

		expect(screen.getByText('Status 1')).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Page 2' })).toBeInTheDocument();
	});

	it('keeps pagination visible and avoids no-results when an empty cached page fails revalidation while total > 0', async () => {
		const user = userEvent.setup();
		const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
		let total = 26;
		let failPage2 = false;

		const listEndpoint = jest.fn(async ({ offset = 0 }) => {
			if (offset === 25 && failPage2) {
				throw new Error('Network error');
			}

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
			wrapper: mockAppRoot().withQueryClient(queryClient).withEndpoint('GET', '/v1/custom-user-status.list', listEndpoint).build(),
		});

		await waitFor(() => {
			expect(screen.getByText('Status 1')).toBeInTheDocument();
		});

		await user.click(screen.getByRole('button', { name: 'Page 2' }));

		await waitFor(() => {
			expect(screen.getByText('Status 26')).toBeInTheDocument();
		});

		// Delete the only item on page 2 -> caches empty statuses with total: 25 for offset: 25 and clamps to page 1
		total = 25;
		act(() => {
			mockReload.current();
		});

		await waitFor(() => {
			expect(screen.getByText('Status 1')).toBeInTheDocument();
		});

		// Recreate a 26th status -> page 1 sees total: 26, while page 2 cache still has statuses: [] and total: 25
		total = 26;
		act(() => {
			mockReload.current();
		});

		await waitFor(() => {
			expect(screen.getByRole('button', { name: 'Page 2' })).toBeInTheDocument();
		});

		failPage2 = true;
		await user.click(screen.getByRole('button', { name: 'Page 2' }));

		await waitFor(() => {
			expect(
				queryClient
					.getQueryCache()
					.getAll()
					.some((query) => query.state.status === 'error' && query.state.fetchStatus === 'idle'),
			).toBe(true);
		});

		expect(screen.queryByText('No_results_found')).not.toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Page 1' })).toBeInTheDocument();
	});

	it('waits for revalidation before clamping when returning to page 2 with stale cached total', async () => {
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

		// Delete the only item on page 2 -> caches total: 25 for offset: 25 and clamps to page 1
		total = 25;
		act(() => {
			mockReload.current();
		});

		await waitFor(() => {
			expect(screen.getByText('Status 1')).toBeInTheDocument();
		});

		// Recreate a 26th status -> only active page 1 (offset: 0) refetches; offset: 25 cache stays stale at total: 25
		total = 26;
		act(() => {
			mockReload.current();
		});

		await waitFor(() => {
			expect(screen.getByRole('button', { name: 'Page 2' })).toBeInTheDocument();
		});

		let resolveRevalidation!: () => void;
		const revalidationGate = new Promise<void>((resolve) => {
			resolveRevalidation = resolve;
		});

		listEndpoint.mockImplementationOnce(async ({ offset = 0 }) => {
			await revalidationGate;
			return {
				statuses: createStatuses(1, offset),
				count: 1,
				offset,
				total: 26,
				success: true,
			};
		});

		// Click Page 2 while offset: 25 has stale cached total: 25 and is revalidating
		await user.click(screen.getByRole('button', { name: 'Page 2' }));

		await waitFor(() => {
			expect(listEndpoint).toHaveBeenLastCalledWith(
				expect.objectContaining({
					offset: 25,
				}),
			);
		});

		// Resolve revalidation; page 2 should stay open and render Status 26 without clamping back to page 1
		await act(async () => {
			resolveRevalidation();
		});

		await waitFor(() => {
			expect(screen.getByText('Status 26')).toBeInTheDocument();
		});
		expect(listEndpoint).toHaveBeenLastCalledWith(
			expect.objectContaining({
				offset: 25,
			}),
		);
	});
});
