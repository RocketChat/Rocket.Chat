import { screen } from '@testing-library/react';

import Scrollable from './Scrollable';
import { render } from '../../testing';
import { Box } from '../Box';

describe('Scrollabe Component', () => {
	it('makes its child scrollable', () => {
		render(
			<Scrollable>
				<Box data-testid='content' />
			</Scrollable>,
		);

		// The stylesheet that scrolls it is not loaded in jsdom; the Overflow characterization reads the style in a browser
		expect(screen.getByTestId('content')).toHaveClass('rcx-scrollable', 'rcx-scrollable--both');
	});
});
