import { composeStories } from '@storybook/react';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';

import * as stories from './WindowFlows.stories.js';

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story] as const);

// Played first: each flow story is the state its `play` leaves behind, and asserts on the way there.
test.each(testCases)('%s should play and have no a11y violations', async (_storyname, Story) => {
	const { container } = render(<Story />);
	await Story.play?.({ canvasElement: container });

	// Several windows drawn in one document, each with the headings and landmarks of a page of its own: two calls
	// side by side are two "Conference call" regions here, and one per document in the application.
	const results = await axe(container, { rules: { 'heading-order': { enabled: false }, 'landmark-unique': { enabled: false } } });
	expect(results).toHaveNoViolations();
});
