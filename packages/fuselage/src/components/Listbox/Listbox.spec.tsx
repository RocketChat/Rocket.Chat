import { render, screen } from '@testing-library/react';

import Listbox from './Listbox.js';
import { FlexItem } from '../Flex/index.js';

it('should take the place a FlexItem around it gives it', () => {
	render(
		<FlexItem order={1}>
			<Listbox id='ordered' aria-label='ordered' />
		</FlexItem>,
	);

	expect(screen.getByRole('listbox', { name: 'ordered' })).toHaveStyle({ order: '1' });
});
