import { composeStories } from '@storybook/react';
import { screen } from '@testing-library/react';

import Message from './Message';
import * as stories from './Messages.stories';
import { render } from '../../testing';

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
