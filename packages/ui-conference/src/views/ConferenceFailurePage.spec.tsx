import { composeStories } from '@storybook/react';
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { axe } from 'jest-axe';

import ConferenceFailurePage from './ConferenceFailurePage.js';
import * as stories from './ConferenceFailurePage.stories.js';
import { WindowFailure, windowFailures } from '../lib/windowFailures.js';

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story] as const);

// `heading-order` is off: the page goes from the header's h1 to the state title's h3, as every state page here does.
test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
	const { container } = render(<Story />);

	const results = await axe(container, { rules: { 'heading-order': { enabled: false } } });
	expect(results).toHaveNoViolations();
});

const failures = Object.values(WindowFailure);

it.each(failures.filter((failure) => windowFailures[failure].retry))('offers the way back from %s', async (failure) => {
	const onRetry = jest.fn();
	const onClose = jest.fn();
	render(<ConferenceFailurePage failure={failure} onRetry={onRetry} onClose={onClose} />);

	await userEvent.click(screen.getByRole('button', { name: windowFailures[failure].retry }));
	expect(onRetry).toHaveBeenCalled();

	await userEvent.click(screen.getByRole('button', { name: 'Close' }));
	expect(onClose).toHaveBeenCalled();
});

it.each(failures.filter((failure) => !windowFailures[failure].retry))('offers only the way out from %s', async (failure) => {
	const onClose = jest.fn();
	render(<ConferenceFailurePage failure={failure} onRetry={jest.fn()} onClose={onClose} />);

	expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Close']);

	await userEvent.click(screen.getByRole('button', { name: 'Close' }));
	expect(onClose).toHaveBeenCalled();
});
