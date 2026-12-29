import { composeStories } from '@storybook/react';
import { screen } from '@testing-library/react';

import { render } from '../../testing.js';
import Message from './Message.js';
import * as stories from './Messages.stories.js';

const { Default } = composeStories(stories);

describe('[Message Component]', () => {
	it('renders without crashing', () => {
		render(<Default />);
		expect(screen.getByText('@haylie.george')).toBeInTheDocument();
	});

	it('sets testID as data-testid on the row', () => {
		render(<Message testID='message' />);
		expect(screen.getByTestId('message')).toHaveClass('rcx-message');
	});
});
