import { screen } from '@testing-library/react';

import { render } from '../../testing';
import Tile from './Tile';

describe('[Tile Component]', () => {
	it('renders its content at the default elevation', () => {
		render(<Tile>Content</Tile>);

		expect(screen.getByText('Content')).toHaveClass('rcx-tile', 'rcx-tile--elevation-1');
	});
});
