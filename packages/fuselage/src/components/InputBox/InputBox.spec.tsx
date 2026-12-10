import { composeStories } from '@storybook/react';
import { screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { useEffect, useState } from 'react';

import InputBox from './InputBox.js';
import * as stories from './InputBox.stories.js';
import { render } from '../../testing.js';
import { FlexItem } from '../Flex/index.js';
import { Margins } from '../Margins/index.js';

const { WithAddon, WithFlushEndAddon } = composeStories(stories);

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story]);

test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
	const { container } = render(<Story />);

	const results = await axe(container);
	expect(results).toHaveNoViolations();
});

it('should mark the input invalid when error changes asynchronously', async () => {
	const TestComponent = () => {
		const [error, setError] = useState<string | undefined>(undefined);

		useEffect(() => {
			setTimeout(() => {
				setError('Error');
			}, 100);
		}, []);

		return <WithAddon aria-label='test-input' error={error} />;
	};

	render(<TestComponent />);

	await waitFor(() => {
		expect(screen.getByRole('textbox', { name: /test-input/i })).toBeInvalid();
	});
});

it.each([
	['without an addon', InputBox],
	['with an addon', WithAddon],
])('should keep the field and what was typed in it when it turns disabled, %s', async (_, Field) => {
	const { rerender } = render(<Field type='text' aria-label='field' />);
	const input = screen.getByRole('textbox', { name: 'field' });
	await userEvent.type(input, 'typed');

	rerender(<Field type='text' aria-label='field' disabled />);

	expect(screen.getByRole('textbox', { name: 'field' })).toBe(input);
	expect(input).toHaveValue('typed');
});

it('should take what a wrapper like Margins hands it on the outermost element, the field or the box around it', () => {
	render(
		<>
			<Margins inline='x8'>
				<InputBox type='text' aria-label='plain' />
			</Margins>
			<Margins inline='x8'>
				<WithAddon aria-label='with-addon' />
			</Margins>
		</>,
	);

	const isMargin = (name: string) => name.startsWith('rcx-css-');
	const plain = screen.getByRole('textbox', { name: 'plain' });
	const withAddon = screen.getByRole('textbox', { name: 'with-addon' });
	expect([...plain.classList].some(isMargin)).toBe(true);
	expect([...(withAddon.parentElement?.classList ?? [])].some(isMargin)).toBe(true);
	expect([...withAddon.classList].some(isMargin)).toBe(false);
});

it('should take the place a FlexItem around it gives it', () => {
	render(
		<FlexItem order={1}>
			<InputBox type='text' aria-label='ordered' />
		</FlexItem>,
	);

	expect(screen.getByRole('textbox', { name: 'ordered' })).toHaveStyle({ order: '1' });
});

it('should put className on the wrapper only when there is an addon', () => {
	render(<WithAddon className='custom' aria-label='with-addon' />);

	const input = screen.getByRole('textbox', { name: 'with-addon' });
	// oxlint-disable-next-line testing-library/no-node-access -- the addon wrapper has no role, label or text of its own
	expect(input.parentElement).toHaveClass('custom');
	expect(input).not.toHaveClass('custom');
});

it('should put className on the input when there is no addon', () => {
	render(<InputBox type='text' className='custom' aria-label='plain' />);

	expect(screen.getByRole('textbox', { name: 'plain' })).toHaveClass('custom');
});

it('should flush the end addon only when requested', () => {
	render(
		<>
			<WithAddon aria-label='regular' />
			<WithFlushEndAddon aria-label='flush' />
		</>,
	);

	// oxlint-disable-next-line testing-library/no-node-access -- the addon wrapper has no role, label or text of its own
	expect(screen.getByRole('textbox', { name: 'regular' }).parentElement).not.toHaveClass('rcx-input-box__wrapper--end-addon-flush');
	// oxlint-disable-next-line testing-library/no-node-access -- the addon wrapper has no role, label or text of its own
	expect(screen.getByRole('textbox', { name: 'flush' }).parentElement).toHaveClass('rcx-input-box__wrapper--end-addon-flush');
});

it('should keep the options of a select', () => {
	render(
		<InputBox type='select' aria-label='plan'>
			<option value='free'>Free</option>
			<option value='pro'>Pro</option>
		</InputBox>,
	);

	expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Free', 'Pro']);
});
