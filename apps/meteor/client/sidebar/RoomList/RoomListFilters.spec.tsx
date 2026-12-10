import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import RoomListFilters from './RoomListFilters';
import type { RoomListFilter, RoomListFilterCounts } from '../lib/roomListFilters';

// What the row and the pills with every label measure; nothing is measured until a test says so.
let mockRowWidth: number | undefined;
let mockLabelledWidth: number | undefined;

jest.mock('@rocket.chat/fuselage-hooks', () => ({
	...jest.requireActual('@rocket.chat/fuselage-hooks'),
	useResizeObserver: () => ({
		ref: { current: null },
		contentBoxSize: { inlineSize: mockRowWidth },
		borderBoxSize: { inlineSize: mockLabelledWidth },
	}),
}));

const appRoot = mockAppRoot()
	.withTranslations('en', 'core', {
		Room_filters: 'Room filters',
		Unread: 'Unread',
		Mentions: 'Mentions',
		Drafts: 'Drafts',
	})
	.build();

const renderFilters = ({
	filter,
	counts = { unread: 12, mentions: 3, drafts: 0 },
	onToggle = jest.fn(),
}: { filter?: RoomListFilter; counts?: RoomListFilterCounts; onToggle?: (filter: RoomListFilter) => void } = {}) => ({
	onToggle,
	...render(<RoomListFilters filter={filter} counts={counts} onToggle={onToggle} />, { wrapper: appRoot }),
});

const filtersGroup = () => screen.getByRole('group', { name: 'Room filters' });

describe('RoomListFilters', () => {
	beforeEach(() => {
		mockRowWidth = undefined;
		mockLabelledWidth = undefined;
	});

	it('offers the three filters as toggle buttons, in order, none of them on', () => {
		renderFilters();

		const buttons = within(filtersGroup()).getAllByRole('button');

		expect(buttons).toHaveLength(3);
		['Unread 12', 'Mentions 3', 'Drafts'].forEach((name, index) => expect(buttons[index]).toHaveAccessibleName(name));
		buttons.forEach((button) => expect(button).toHaveAttribute('aria-pressed', 'false'));
	});

	it('says how many rooms a filter keeps, and nothing when it keeps none', () => {
		renderFilters({ counts: { unread: 1, mentions: 0, drafts: 0 } });

		expect(screen.getByRole('button', { name: 'Unread 1' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Mentions' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Drafts' })).toBeInTheDocument();
	});

	it('stops counting at 99', () => {
		renderFilters({ counts: { unread: 100, mentions: 99, drafts: 0 } });

		expect(screen.getByRole('button', { name: 'Unread 99+' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Mentions 99' })).toBeInTheDocument();
	});

	it('marks only the filter in effect as pressed', () => {
		renderFilters({ filter: 'mentions' });

		expect(screen.getByRole('button', { name: 'Unread 12' })).toHaveAttribute('aria-pressed', 'false');
		expect(screen.getByRole('button', { name: 'Mentions 3' })).toHaveAttribute('aria-pressed', 'true');
		expect(screen.getByRole('button', { name: 'Drafts' })).toHaveAttribute('aria-pressed', 'false');
	});

	it('reports the filter pressed, with the pointer or the keyboard, whether or not it keeps any room', async () => {
		const { onToggle } = renderFilters({ filter: 'unread' });

		await userEvent.click(screen.getByRole('button', { name: 'Drafts' }));
		expect(onToggle).toHaveBeenLastCalledWith('drafts');

		screen.getByRole('button', { name: 'Unread 12' }).focus();
		await userEvent.keyboard('{Enter}');
		expect(onToggle).toHaveBeenLastCalledWith('unread');

		expect(onToggle).toHaveBeenCalledTimes(2);
	});

	it('has no accessibility violations', async () => {
		const { container } = renderFilters({ filter: 'unread' });

		expect(await axe(container)).toHaveNoViolations();
	});
	describe('when the labels do not fit the row', () => {
		beforeEach(() => {
			mockRowWidth = 256;
			mockLabelledWidth = 295;
		});

		it('folds the pills that are off to their icon and count, keeping the label of the one in effect', () => {
			renderFilters({ filter: 'mentions' });

			const unread = screen.getByRole('button', { name: 'Unread 12' });
			const mentions = screen.getByRole('button', { name: 'Mentions 3' });

			expect(within(unread).queryByText('Unread')).not.toBeInTheDocument();
			expect(within(unread).getByText('12')).toBeInTheDocument();
			expect(unread).toHaveAttribute('title', 'Unread');

			expect(within(mentions).getByText('Mentions')).toBeInTheDocument();
			expect(within(mentions).getByText('3')).toBeInTheDocument();
			expect(mentions).not.toHaveAttribute('title');
		});

		it('folds all three while none is in effect', () => {
			renderFilters();

			['Unread', 'Mentions', 'Drafts'].forEach((label) => {
				const pill = screen.getByTitle(label);

				expect(pill).toHaveAttribute('aria-pressed', 'false');
				expect(within(pill).queryByText(label)).not.toBeInTheDocument();
			});
		});

		it('still names a folded pill with nothing to count', () => {
			renderFilters();

			expect(screen.getByTitle('Drafts')).toHaveAccessibleName('Drafts');
		});

		it('still reports the pill pressed', async () => {
			const { onToggle } = renderFilters({ filter: 'mentions' });

			await userEvent.click(screen.getByRole('button', { name: 'Unread 12' }));

			expect(onToggle).toHaveBeenCalledWith('unread');
		});

		it('has no accessibility violations', async () => {
			const { container } = renderFilters({ filter: 'mentions' });

			expect(await axe(container)).toHaveNoViolations();
		});
	});

	it('shows every label once the three fit the row', () => {
		mockRowWidth = 256;
		mockLabelledWidth = 241;

		renderFilters({ filter: 'mentions' });

		['Unread', 'Mentions', 'Drafts'].forEach((label) => {
			const pill = screen.getByRole('button', { name: new RegExp(`^${label}`) });

			expect(within(pill).getByText(label)).toBeInTheDocument();
			expect(pill).not.toHaveAttribute('title');
		});
	});

	it('keeps the pills it measures the labels with out of reach', () => {
		renderFilters();

		const reachable = screen.getAllByRole('button');
		const measured = screen.getAllByRole('button', { hidden: true }).filter((button) => !reachable.includes(button));

		expect(reachable).toHaveLength(3);
		expect(measured).toHaveLength(3);
		measured.forEach((button) => {
			expect(button).toBeDisabled();
			expect(button).toHaveAttribute('tabindex', '-1');
		});
	});
});
