import { mockAppRoot } from '@rocket.chat/mock-providers';
import { composeStories } from '@storybook/react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import * as stories from './CallsContextualbar.stories';

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story] as const);

const { LinksTab, HistoryOnly } = composeStories(stories);

test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
	const { container } = render(<Story />, { wrapper: mockAppRoot().build() });

	const results = await axe(container);
	expect(results).toHaveNoViolations();
});

it('is titled Calls and shows one tab per part of the panel, the selected one marked', () => {
	render(<LinksTab />, { wrapper: mockAppRoot().build() });

	expect(screen.getByRole('dialog', { name: 'Calls' })).toBeInTheDocument();
	expect(screen.getAllByRole('tab').map((tab) => [tab.textContent, tab.getAttribute('aria-selected')])).toEqual([
		['Links', 'true'],
		['History', 'false'],
	]);
});

it('labels the panel with the selected tab, which controls it', () => {
	render(<LinksTab />, { wrapper: mockAppRoot().build() });

	const panel = screen.getByRole('tabpanel', { name: 'Links' });
	expect(screen.getByRole('tab', { name: 'Links' })).toHaveAttribute('aria-controls', panel.id);
	expect(screen.getByRole('tab', { name: 'History' })).toHaveAttribute('aria-controls', panel.id);
});

it('asks for the tab picked', async () => {
	const onSelectTab = jest.fn();
	render(<LinksTab onSelectTab={onSelectTab} />, { wrapper: mockAppRoot().build() });

	await userEvent.click(screen.getByRole('tab', { name: 'History' }));

	expect(onSelectTab).toHaveBeenCalledWith('history');
});

it('shows no tabs when there is only one', () => {
	render(<HistoryOnly />, { wrapper: mockAppRoot().build() });

	expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
	expect(screen.queryByRole('tabpanel')).not.toBeInTheDocument();
	expect(screen.getByText('No_history')).toBeInTheDocument();
});
