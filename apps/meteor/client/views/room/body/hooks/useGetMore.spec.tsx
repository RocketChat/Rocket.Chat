import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';

import { useGetMore } from './useGetMore';
import { RoomHistoryManager } from '../../../../lib/RoomHistoryManager';
import { getBoundingClientRect } from '../../../../lib/scrolling';

jest.mock('../../../../lib/RoomHistoryManager', () => ({
	RoomHistoryManager: {
		isLoading: jest.fn(),
		isLoadingNext: jest.fn(),
		hasMore: jest.fn(),
		hasMoreNext: jest.fn(),
		getMore: jest.fn(),
		getMoreNext: jest.fn(),
		on: jest.fn(() => () => undefined),
	},
}));

jest.mock('../../../../lib/scrolling', () => ({
	getBoundingClientRect: jest.fn(),
}));

const mockGetMore = jest.fn();

describe('useGetMore', () => {
	it('should call getMore when scrolling near top and hasMore is true', async () => {
		const root = mockAppRoot();

		const Test = () => {
			const [atBottom] = useState(false);
			const { innerRef } = useGetMore('room-id', atBottom);
			return (
				<div ref={innerRef as any} style={{ height: '100px', overflowY: 'scroll' }} data-testid='scrollable-element'>
					<div style={{ height: '800px' }}></div>
				</div>
			);
		};
		(RoomHistoryManager.isLoading as jest.Mock).mockReturnValue(false);
		(RoomHistoryManager.hasMore as jest.Mock).mockReturnValue(true);
		(RoomHistoryManager.hasMoreNext as jest.Mock).mockReturnValue(false);
		(RoomHistoryManager.getMore as jest.Mock).mockImplementation(mockGetMore);

		(getBoundingClientRect as jest.Mock).mockReturnValue({
			scrollTop: 10,
			clientHeight: 100,
			scrollHeight: 800,
		});

		render(<Test />, {
			wrapper: root.build(),
		});

		const scrollableElement = screen.getByTestId('scrollable-element');
		scrollableElement.scrollTop = 10;
		// Simulate real user input before the scroll — the hook ignores observer / programmatic
		// scroll events until the user has interacted with the list.
		scrollableElement.dispatchEvent(new Event('wheel'));
		scrollableElement.dispatchEvent(new Event('scroll'));

		expect(screen.getByTestId('scrollable-element')).toBeInTheDocument();

		await waitFor(() => {
			expect(RoomHistoryManager.getMore).toHaveBeenCalledWith('room-id');
		});
	});

	it.each([
		{ scrollTop: 150, loads: true },
		{ scrollTop: 250, loads: false },
	])('loads the previous page only within two viewports of the top (scrollTop $scrollTop)', async ({ scrollTop, loads }) => {
		const root = mockAppRoot();

		const Test = () => {
			const { innerRef } = useGetMore('room-id', false);
			return (
				<div ref={innerRef as any} data-testid='scrollable-element'>
					<div style={{ height: '800px' }}></div>
				</div>
			);
		};
		(RoomHistoryManager.isLoading as jest.Mock).mockReturnValue(false);
		(RoomHistoryManager.hasMore as jest.Mock).mockReturnValue(true);
		(RoomHistoryManager.hasMoreNext as jest.Mock).mockReturnValue(false);
		(RoomHistoryManager.getMore as jest.Mock).mockClear();
		(getBoundingClientRect as jest.Mock).mockReturnValue({ scrollTop, clientHeight: 100, scrollHeight: 800 });

		render(<Test />, { wrapper: root.build() });

		const scrollableElement = screen.getByTestId('scrollable-element');
		scrollableElement.dispatchEvent(new Event('wheel'));
		scrollableElement.dispatchEvent(new Event('scroll'));

		await new Promise((resolve) => setTimeout(resolve, 150));

		expect(RoomHistoryManager.getMore).toHaveBeenCalledTimes(loads ? 1 : 0);
	});

	it('should not call getMore when the container has no size (hidden behind the contextual bar)', async () => {
		const root = mockAppRoot();

		const Test = () => {
			const [atBottom] = useState(false);
			const { innerRef } = useGetMore('room-id', atBottom);
			return (
				<div style={{ display: 'none' }}>
					<div ref={innerRef as any} style={{ height: '100px', overflowY: 'scroll' }} data-testid='scrollable-element'>
						<div style={{ height: '800px' }}></div>
					</div>
				</div>
			);
		};
		(RoomHistoryManager.isLoading as jest.Mock).mockReturnValue(false);
		(RoomHistoryManager.hasMore as jest.Mock).mockReturnValue(true);
		(RoomHistoryManager.hasMoreNext as jest.Mock).mockReturnValue(false);
		(RoomHistoryManager.getMore as jest.Mock).mockClear();

		(getBoundingClientRect as jest.Mock).mockReturnValue({
			scrollTop: 0,
			clientHeight: 0,
			scrollHeight: 0,
		});

		render(<Test />, {
			wrapper: root.build(),
		});

		const scrollableElement = screen.getByTestId('scrollable-element');
		scrollableElement.dispatchEvent(new Event('wheel'));
		scrollableElement.dispatchEvent(new Event('scroll'));

		await new Promise((resolve) => setTimeout(resolve, 150));

		expect(RoomHistoryManager.getMore).not.toHaveBeenCalled();
	});

	it('should call getMoreNext when scrolling near bottom and hasMoreNext is true', () => {
		const root = mockAppRoot();
		(RoomHistoryManager.isLoading as jest.Mock).mockReturnValue(false);
		(RoomHistoryManager.hasMore as jest.Mock).mockReturnValue(false);
		(RoomHistoryManager.hasMoreNext as jest.Mock).mockReturnValue(true);
		(RoomHistoryManager.getMoreNext as jest.Mock).mockImplementation(mockGetMore);

		const Test = () => {
			const [atBottom] = useState(false);
			const { innerRef } = useGetMore('room-id', atBottom);
			return (
				<div ref={innerRef as any} style={{ height: '100px', overflowY: 'scroll' }} data-testid='scrollable-element'>
					<div style={{ height: '800px' }}></div>
				</div>
			);
		};
		(getBoundingClientRect as jest.Mock).mockReturnValue({
			scrollTop: 700,
			clientHeight: 100,
			scrollHeight: 800,
		});
		render(<Test />, {
			wrapper: root.build(),
		});
		const scrollableElement = screen.getByTestId('scrollable-element');
		scrollableElement.scrollTop = 700;
		// Simulate real user input before the scroll — the hook ignores observer / programmatic
		// scroll events until the user has interacted with the list.
		scrollableElement.dispatchEvent(new Event('wheel'));
		scrollableElement.dispatchEvent(new Event('scroll'));
		expect(screen.getByTestId('scrollable-element')).toBeInTheDocument();
		expect(RoomHistoryManager.getMoreNext).toHaveBeenCalledWith('room-id');
	});
});
