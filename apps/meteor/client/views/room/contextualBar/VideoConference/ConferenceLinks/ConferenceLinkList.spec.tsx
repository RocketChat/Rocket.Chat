import { mockAppRoot } from '@rocket.chat/mock-providers';
import { composeStories } from '@storybook/react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { expectListKeyboard } from '../../../../../../tests/mocks/utils/listContract';
import type { ConferenceLink } from './ConferenceLink';
import ConferenceLinkList from './ConferenceLinkList';
import type { ConferenceLinkListProps } from './ConferenceLinkList';
import * as stories from './ConferenceLinkList.stories';

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story] as const);

const weekly: ConferenceLink = { _id: 'weekly-id', title: 'Weekly sync', url: 'weekly-sync', ongoing: false };
const standup: ConferenceLink = { _id: 'standup-id', title: 'Daily standup', url: 'daily-standup', ongoing: true };

const showList = (props: Partial<ConferenceLinkListProps> = {}) => {
	const handlers = {
		onOpen: jest.fn(),
		onCopy: jest.fn(),
		onEdit: jest.fn(),
		onDelete: jest.fn(),
		onCreate: jest.fn(),
	};

	render(<ConferenceLinkList links={[weekly, standup]} loading={false} canManage canCreate {...handlers} {...props} />, {
		wrapper: mockAppRoot().build(),
	});

	return handlers;
};

const getRow = (title: string) => {
	const row = screen.getAllByRole('listitem').find((item) => within(item).queryByRole('button', { name: title }));
	if (!row) {
		throw new Error(`no row for ${title}`);
	}
	return within(row);
};

test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
	const { container } = render(<Story />, { wrapper: mockAppRoot().build() });

	const results = await axe(container);
	expect(results).toHaveNoViolations();
});

it('follows the keyboard model of a list of rows', async () => {
	showList();

	await expectListKeyboard(screen.getByRole('list', { name: 'Conference_links' }));
});

it('lists each link under its title, in the order given', () => {
	showList();

	const rows = within(screen.getByRole('list', { name: 'Conference_links' })).getAllByRole('listitem');
	expect(rows.map((row) => within(row).getAllByRole('button')[0])).toEqual([
		screen.getByRole('button', { name: 'Weekly sync' }),
		screen.getByRole('button', { name: 'Daily standup' }),
	]);
});

// The marker sits beside the title, so the title's button is described by it too.
it('marks a link whose conference is ongoing', () => {
	showList();

	expect(screen.getByRole('button', { name: 'Daily standup' })).toHaveAccessibleDescription('Ongoing');
	expect(screen.getByRole('button', { name: 'Weekly sync' })).not.toHaveAccessibleDescription();
	expect(screen.getAllByText('Ongoing')).toHaveLength(1);
});

it.each([
	['Weekly sync', 'onOpen'],
	['Copy_link', 'onCopy'],
	['Edit', 'onEdit'],
	['Delete', 'onDelete'],
] as const)('calls the handler of %s with the link of its row', async (name, handler) => {
	const handlers = showList();

	await userEvent.click(getRow('Weekly sync').getByRole('button', { name }));

	expect(handlers[handler]).toHaveBeenCalledTimes(1);
	expect(handlers[handler]).toHaveBeenCalledWith(weekly);
});

it('creates a link from the footer', async () => {
	const handlers = showList();

	await userEvent.click(screen.getByRole('button', { name: 'Create_link' }));

	expect(handlers.onCreate).toHaveBeenCalledTimes(1);
});

it('gives someone who may not manage links only opening and copying them', () => {
	showList({ canManage: false, canCreate: false });

	expect(getRow('Weekly sync').getByRole('button', { name: 'Copy_link' })).toBeInTheDocument();
	expect(getRow('Weekly sync').queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
	expect(getRow('Weekly sync').queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'Create_link' })).not.toBeInTheDocument();
});

it('offers no create button where creating is refused, and still lets the links be managed', async () => {
	const handlers = showList({ canCreate: false });

	expect(screen.queryByRole('button', { name: 'Create_link' })).not.toBeInTheDocument();

	await userEvent.click(getRow('Weekly sync').getByRole('button', { name: 'Edit' }));
	expect(handlers.onEdit).toHaveBeenCalledWith(weekly);
});

it('says when the room has no links', () => {
	showList({ links: [] });

	expect(screen.getByText('No_conference_links')).toBeInTheDocument();
	expect(screen.queryByRole('list')).not.toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'Create_link' })).toBeInTheDocument();
});

it('shows neither the list nor the empty state while loading or after failing', () => {
	showList({ links: [], loading: true });
	expect(screen.queryByText('No_conference_links')).not.toBeInTheDocument();

	showList({ links: [], error: new Error('Unreachable') });
	expect(screen.getByText('Something_went_wrong')).toBeInTheDocument();
	expect(screen.queryByText('No_conference_links')).not.toBeInTheDocument();
});

// A list read again in the background keeps what it had when the new read fails.
it('keeps showing the links it has when reading them again fails', () => {
	showList({ error: new Error('Unreachable') });

	expect(screen.queryByText('Something_went_wrong')).not.toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'Weekly sync' })).toBeInTheDocument();
});
