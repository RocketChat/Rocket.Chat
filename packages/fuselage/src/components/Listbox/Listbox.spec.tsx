import { render, screen } from '@testing-library/react';

import { FlexItem } from '../Flex';
import Listbox from './Listbox';

it('should take the place a FlexItem around it gives it', () => {
	render(
		<FlexItem order={1}>
			<Listbox id='ordered' aria-label='ordered' />
		</FlexItem>,
	);

	expect(screen.getByRole('listbox', { name: 'ordered' })).toHaveStyle({ order: '1' });
});
