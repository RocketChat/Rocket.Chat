import { composeStories } from '@storybook/react';
import { screen } from '@testing-library/react';
import { axe } from 'jest-axe';

import * as stories from './MessageToolbar.stories';
import MessageToolbarWrapper from './MessageToolbarWrapper';
import { render } from '../../../testing';
import * as stories from './MessageToolbar.stories';

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story]);

describe('[MessageToolbar Rendering]', () => {
	test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
		const { container } = render(<Story />);

		const results = await axe(container);
		expect(results).toHaveNoViolations();
	});
});

describe('MessageToolbarWrapper', () => {
	it('should leave room for the read receipt unless it is flush with the edge', () => {
		const { rerender } = render(<MessageToolbarWrapper data-testid='wrapper' />);

		expect(screen.getByTestId('wrapper')).not.toHaveClass('rcx-message-toolbar__wrapper--flush');

		rerender(<MessageToolbarWrapper data-testid='wrapper' flush />);

		expect(screen.getByTestId('wrapper')).toHaveClass('rcx-message-toolbar__wrapper--flush');
	});
});
