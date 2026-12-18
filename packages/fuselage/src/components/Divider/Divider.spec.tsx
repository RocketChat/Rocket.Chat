import { composeStories } from '@storybook/react';
import { screen } from '@testing-library/react';

import { render } from '../../testing';
import * as stories from './Divider.stories';

const { Default } = composeStories(stories);

describe('[Divider Component]', () => {
	it('renders without crashing', () => {
		render(<Default />);
		expect(screen.getByRole('separator')).toHaveClass('rcx-divider');
	});
});
