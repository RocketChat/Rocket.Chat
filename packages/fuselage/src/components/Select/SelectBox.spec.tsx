import { fireEvent, render, screen } from '@testing-library/react';

import { MultiSelect } from '../MultiSelect/index.js';
import { Scrollable } from '../Scrollable/index.js';

it('should report its scrolling to a Scrollable around it', () => {
	const onScrollContent = jest.fn();
	render(
		<Scrollable vertical onScrollContent={onScrollContent}>
			<MultiSelect aria-label='letters' options={[['a', 'Alpha']]} onChange={jest.fn()} />
		</Scrollable>,
	);

	// oxlint-disable-next-line testing-library/no-node-access -- the box of the select has no role, label or text of its own
	fireEvent.scroll(screen.getByRole('combobox', { name: 'letters' }).closest('.rcx-select') as Element);

	expect(onScrollContent).toHaveBeenCalled();
});
