import { composeStories } from '@storybook/react';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';

import * as stories from './WindowFlows.stories.js';

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story] as const);

// Played first: each flow story is the state its `play` leaves behind, and asserts on the way there.
test.each(testCases)('%s should play and have no a11y violations', async (_storyname, Story) => {
	const { container } = render(<Story />);
	await Story.play?.({ canvasElement: container });

	// A window drawn inside a page, with the headings of a page of its own.
	const results = await axe(container, { rules: { 'heading-order': { enabled: false } } });
	expect(results).toHaveNoViolations();
});
