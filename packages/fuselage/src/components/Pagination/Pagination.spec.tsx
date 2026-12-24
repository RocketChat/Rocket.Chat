import { composeStories } from '@storybook/react';
import { fireEvent, screen } from '@testing-library/react';
import { axe } from 'jest-axe';

import { render } from '../../testing';
import * as stories from './Pagination.stories';

const { Default } = composeStories(stories);

jest.mock('react', () => ({
	...jest.requireActual('react'),
	useId: () => 'test-id',
}));

it('%s should have no a11y violations', async () => {
	const { container } = render(<Default />);

	const results = await axe(container);
	expect(results).toHaveNoViolations();
});

it('should override with custom aria-label', () => {
	render(<Default aria-label='Custom Pagination Navigation' />);

	expect(screen.getByLabelText('Custom Pagination Navigation')).toBeInTheDocument();
});

it('does not submit a surrounding form when pagination controls are clicked', () => {
	const onSubmit = jest.fn((event) => event.preventDefault());
	const onSetCurrent = jest.fn();
	const onSetItemsPerPage = jest.fn();

	render(
		<form onSubmit={onSubmit}>
			<Default count={100} current={25} itemsPerPage={25} onSetCurrent={onSetCurrent} onSetItemsPerPage={onSetItemsPerPage} />
		</form>,
	);

	fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
	fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
	fireEvent.click(screen.getByRole('button', { name: 'Page 4' }));
	fireEvent.click(screen.getByRole('button', { name: 'Show 50 items per page' }));

	expect(onSetCurrent.mock.calls).toEqual([[0], [50], [75]]);
	expect(onSetItemsPerPage).toHaveBeenCalledWith(50);
	expect(onSubmit).not.toHaveBeenCalled();
});
