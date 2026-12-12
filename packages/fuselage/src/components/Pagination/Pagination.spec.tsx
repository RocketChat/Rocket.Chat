import { composeStories } from '@storybook/react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import * as stories from './Pagination.stories';
import { render } from '../../testing';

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

it.each([0, 50])('disables both page arrows for zero results at offset %i', async (current) => {
	const onSetCurrent = jest.fn();
	render(<Default count={0} current={current} onSetCurrent={onSetCurrent} />);

	const previous = screen.getByRole('button', { name: 'Previous page' });
	const next = screen.getByRole('button', { name: 'Next page' });

	await userEvent.click(previous);
	await userEvent.click(next);
	expect(onSetCurrent).not.toHaveBeenCalled();
	expect(previous).toBeDisabled();
	expect(next).toBeDisabled();
});

it('advances to the last page of a non-empty result set', async () => {
	const onSetCurrent = jest.fn();
	const { rerender } = render(<Default count={26} current={0} onSetCurrent={onSetCurrent} />);
	await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
	expect(onSetCurrent).toHaveBeenCalledWith(25);

	rerender(<Default count={26} current={25} onSetCurrent={onSetCurrent} />);
	expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
	expect(screen.getByRole('button', { name: 'Previous page' })).toBeEnabled();
});
