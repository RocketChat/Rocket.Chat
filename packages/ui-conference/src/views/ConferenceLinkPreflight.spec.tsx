import { mockAppRoot } from '@rocket.chat/mock-providers';
import { composeStories } from '@storybook/react';
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { callPreferencesStorageKey } from '../hooks/useCallDevicesInitialState.js';
import ConferenceLinkPreflight from './ConferenceLinkPreflight.js';
import * as stories from './ConferenceLinkPreflight.stories.js';

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story] as const);

const preferencesKey = callPreferencesStorageKey('john.doe');

afterEach(() => {
	localStorage.removeItem(preferencesKey);
});

const renderPreflight = ({ canChooseRinging = false }: { canChooseRinging?: boolean } = {}) => {
	const onConfirm = jest.fn();
	const onCancel = jest.fn();

	render(
		<ConferenceLinkPreflight
			title='Weekly sync'
			capabilities={{ mic: true, cam: true }}
			media={null}
			canChooseRinging={canChooseRinging}
			onConfirm={onConfirm}
			onCancel={onCancel}
		/>,
		{ wrapper: mockAppRoot().withJohnDoe().build() },
	);

	return { onConfirm, onCancel };
};

test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
	const { baseElement } = render(<Story />);

	// `region` off: the page is rendered on its own here; in the product the conference window is the whole page.
	const results = await axe(baseElement, { rules: { region: { enabled: false } } });
	expect(results).toHaveNoViolations();
});

// The conference takes the link's name, so the screen shows it without offering to change it.
it("shows the link's name as a heading, with nothing to edit", () => {
	renderPreflight();

	expect(screen.getByRole('heading', { name: 'Start_a_new_conference' })).toBeInTheDocument();
	expect(screen.getByRole('heading', { level: 3, name: 'Weekly sync' })).toBeInTheDocument();
	expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
});

it('starts with the devices and the ringing chosen', async () => {
	localStorage.setItem(preferencesKey, JSON.stringify({ mic: false, cam: true, ring: true }));
	const { onConfirm } = renderPreflight({ canChooseRinging: true });

	await userEvent.click(screen.getByRole('checkbox', { name: 'Ring_people' }));
	await userEvent.click(screen.getByRole('button', { name: 'Start_call' }));

	expect(onConfirm).toHaveBeenCalledWith({ mic: false, cam: true }, false);
});

it('offers ringing only when asked to', () => {
	renderPreflight();

	expect(screen.queryByRole('checkbox', { name: 'Ring_people' })).not.toBeInTheDocument();
});

it('cancels', async () => {
	const { onCancel, onConfirm } = renderPreflight();

	await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

	expect(onCancel).toHaveBeenCalled();
	expect(onConfirm).not.toHaveBeenCalled();
});
