import { composeStories } from '@storybook/react';
import { screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { useRef } from 'react';
import { useOverlayTriggerState } from 'react-stately';

import { render } from '../../testing';
import Popover from './Popover';
import * as stories from './Popover.stories';

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story]);

describe('[Popover Rendering]', () => {
	test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
		const { container } = render(<Story />);

		const results = await axe(container);
		expect(results).toHaveNoViolations();
	});
});

const OpenPopover = () => {
	const state = useOverlayTriggerState({ defaultOpen: true });
	const triggerRef = useRef<HTMLButtonElement>(null);

	return (
		<>
			<button type='button' ref={triggerRef}>
				Trigger
			</button>
			<Popover state={state} triggerRef={triggerRef}>
				<p>Popover content</p>
			</Popover>
		</>
	);
};

describe('[Popover Placement]', () => {
	afterEach(() => {
		Reflect.deleteProperty(document, 'fullscreenElement');
	});

	it('opens on the body', () => {
		render(<OpenPopover />);

		expect(document.body).toContainElement(screen.getByText('Popover content'));
	});

	// Anything outside the element shown fullscreen is out of sight.
	it('opens inside the element shown fullscreen', () => {
		const fullscreen = document.createElement('div');
		document.body.appendChild(fullscreen);
		Object.defineProperty(document, 'fullscreenElement', { value: fullscreen, configurable: true });

		render(<OpenPopover />);

		expect(fullscreen).toContainElement(screen.getByText('Popover content'));
		fullscreen.remove();
	});
});
