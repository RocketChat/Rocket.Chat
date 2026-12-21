import { screen } from '@testing-library/react';

import { render } from '../../testing';
import Drawer from './Drawer';

describe('[Drawer Component]', () => {
	it('hides the rest of the page from assistive technologies while an overlay is open', () => {
		render(
			<>
				<button type='button'>Elsewhere</button>
				<Drawer id='drawer' open aria-label='Navigation'>
					<button type='button'>Inside</button>
				</Drawer>
			</>,
		);

		expect(screen.queryByRole('button', { name: 'Elsewhere' })).not.toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Inside' })).toBeInTheDocument();
	});

	it('keeps the controls that name the open overlay in aria-controls reachable', () => {
		render(
			<>
				<button type='button' aria-controls='other drawer'>
					Toggle
				</button>
				<Drawer id='drawer' open aria-label='Navigation'>
					<button type='button'>Inside</button>
				</Drawer>
			</>,
		);

		expect(screen.getByRole('button', { name: 'Toggle' })).toBeInTheDocument();
	});
});
