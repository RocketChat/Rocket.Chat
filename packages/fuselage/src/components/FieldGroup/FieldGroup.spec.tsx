import { composeStories } from '@storybook/react';
import { screen } from '@testing-library/react';

import { render } from '../../testing';
import * as stories from './FieldGroup.stories';

const { Default } = composeStories(stories);

describe('[FieldGroup Component]', () => {
	it('renders without crashing', () => {
		render(<Default />);
		expect(screen.getByText('Field #1')).toBeInTheDocument();
	});
});
