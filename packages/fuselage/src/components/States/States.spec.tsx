import { screen } from '@testing-library/react';

import { render } from '../../testing.js';
import States from './States.js';

describe('[States Component]', () => {
	it('renders its content in the states container', () => {
		render(<States>No results</States>);

		expect(screen.getByText('No results')).toHaveClass('rcx-states');
	});
});
