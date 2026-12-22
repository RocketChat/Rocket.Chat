import { composeStories } from '@storybook/react';
import { axe } from 'jest-axe';

import { render } from '../../../testing';
import * as stories from './MessageReactions.stories';

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story]);

describe('[MessageReactions Rendering]', () => {
	test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
		const { container } = render(<Story />);

		const results = await axe(container);
		expect(results).toHaveNoViolations();
	});
});
