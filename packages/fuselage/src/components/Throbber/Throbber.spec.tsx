import { composeStories } from '@storybook/react';
import { screen } from '@testing-library/react';

import { render } from '../../testing';
import * as stories from './Throbber.stories';

const { Default } = composeStories(stories);

describe('[Throbber Component]', () => {
	it('renders without crashing', () => {
		render(<Default data-testid='throbber' />);

		expect(screen.getByTestId('throbber')).toHaveClass('rcx-throbber');
	});
});
