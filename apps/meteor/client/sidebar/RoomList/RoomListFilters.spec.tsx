import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import RoomListFilters from './RoomListFilters';
import type { RoomListFilter, RoomListFilterCounts } from '../lib/roomListFilters';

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
	it('offers the three filters as toggle buttons, in order, none of them on', () => {
		renderFilters();

		const buttons = within(filtersGroup()).getAllByRole('button');

		expect(buttons).toHaveLength(3);
		['Unread 12', 'Mentions 3', 'Drafts 0'].forEach((name, index) => expect(buttons[index]).toHaveAccessibleName(name));
		buttons.forEach((button) => expect(button).toHaveAttribute('aria-pressed', 'false'));
	});

	it('says how many rooms a filter keeps, down to none', () => {
		renderFilters({ counts: { unread: 1, mentions: 0, drafts: 0 } });

		expect(screen.getByRole('button', { name: 'Unread 1' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Mentions 0' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Drafts 0' })).toBeInTheDocument();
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
		expect(screen.getByRole('button', { name: 'Drafts 0' })).toHaveAttribute('aria-pressed', 'false');
	});

	it('reports the filter pressed, with the pointer or the keyboard, whether or not it keeps any room', async () => {
		const { onToggle } = renderFilters({ filter: 'unread' });

		await userEvent.click(screen.getByRole('button', { name: 'Drafts 0' }));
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

	it('shows the name of the filter in effect only, and the others as icon and count with the name as a tooltip', () => {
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

	it('shows no name while no filter is in effect', () => {
		renderFilters();

		['Unread', 'Mentions', 'Drafts'].forEach((label) => {
			const pill = screen.getByTitle(label);

			expect(pill).toHaveAttribute('aria-pressed', 'false');
			expect(within(pill).queryByText(label)).not.toBeInTheDocument();
		});
	});

	it('shows 0 on a pill that keeps no room, so none is an icon alone', () => {
		renderFilters();

		const drafts = screen.getByTitle('Drafts');

		expect(drafts).toHaveAccessibleName('Drafts 0');
		expect(within(drafts).getByText('0')).toBeInTheDocument();
	});

	it('has no accessibility violations with no filter in effect', async () => {
		const { container } = renderFilters();

		expect(await axe(container)).toHaveNoViolations();
	});
});
