import { composeStories } from '@storybook/react';
import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { useContext } from 'react';

import Stepper from './Stepper.js';
import * as stories from './Stepper.stories.js';
import StepperButton from './StepperButton.js';
import StepperValue from './StepperValue.js';
import { render } from '../../testing.js';
import { SegmentContext } from '../Button/SegmentContext.js';

const { Default, Sizes, AtTheLimits, Pagination } = composeStories(stories);

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story]);

const Position = ({ name }: { name: string }) => <span data-testid={name}>{useContext(SegmentContext)?.position}</span>;

describe('[Stepper Component]', () => {
	test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
		const { container } = render(<Story />);

		const results = await axe(container);
		expect(results).toHaveNoViolations();
	});

	it('renders a named group with the buttons around the value', () => {
		render(<Default />);

		const group = screen.getByRole('group', { name: 'Zoom' });
		expect(group).toHaveClass('rcx-stepper', 'rcx-stepper--large');
		expect(screen.getByRole('button', { name: 'Zoom out' })).toHaveClass('rcx-stepper__button');
		expect(screen.getByRole('button', { name: 'Zoom in' })).toHaveClass('rcx-stepper__button');
		expect(screen.getByRole('status')).toHaveTextContent('125%');
	});

	it('announces the value politely and as a whole', () => {
		render(<Default />);

		const value = screen.getByRole('status');
		expect(value).toHaveAttribute('aria-live', 'polite');
		expect(value).toHaveAttribute('aria-atomic', 'true');
	});

	it('describes every button with the value', () => {
		render(<Default />);

		expect(screen.getByRole('button', { name: 'Zoom out' })).toHaveAccessibleDescription('125%');
		expect(screen.getByRole('button', { name: 'Zoom in' })).toHaveAccessibleDescription('125%');
	});

	it('keeps a description the caller sets on a button', () => {
		render(
			<>
				<span id='hint'>Hold Shift to zoom faster</span>
				<Stepper aria-label='Zoom'>
					<StepperButton icon='h-bar' aria-label='Zoom out' aria-describedby='hint' />
					<StepperValue>125%</StepperValue>
					<StepperButton icon='plus' aria-label='Zoom in' />
				</Stepper>
			</>,
		);

		expect(screen.getByRole('button', { name: 'Zoom out' })).toHaveAccessibleDescription('Hold Shift to zoom faster');
		expect(screen.getByRole('button', { name: 'Zoom in' })).toHaveAccessibleDescription('125%');
	});

	it('describes the buttons with a value that has its own id', () => {
		render(
			<Stepper aria-label='Zoom'>
				<StepperButton icon='h-bar' aria-label='Zoom out' />
				<StepperValue id='zoom-level'>125%</StepperValue>
				<StepperButton icon='plus' aria-label='Zoom in' />
			</Stepper>,
		);

		expect(screen.getByRole('button', { name: 'Zoom out' })).toHaveAttribute('aria-describedby', 'zoom-level');
	});

	it('leaves the buttons undescribed without a value', () => {
		render(
			<Stepper aria-label='Zoom'>
				<StepperButton icon='h-bar' aria-label='Zoom out' />
				<StepperButton icon='plus' aria-label='Zoom in' />
			</Stepper>,
		);

		expect(screen.getByRole('button', { name: 'Zoom out' })).not.toHaveAttribute('aria-describedby');
	});

	it('steps the value with the buttons', async () => {
		render(<Default />);

		await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
		expect(screen.getByRole('status')).toHaveTextContent('150%');

		await userEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
		await userEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
		expect(screen.getByRole('status')).toHaveTextContent('100%');
	});

	it('skips the value in the tab order', async () => {
		render(<Default />);

		await userEvent.tab();
		expect(screen.getByRole('button', { name: 'Zoom out' })).toHaveFocus();
		await userEvent.tab();
		expect(screen.getByRole('button', { name: 'Zoom in' })).toHaveFocus();
	});

	it('moves the focus to the other button when one reaches its limit', async () => {
		render(<Pagination />);

		const previous = screen.getByRole('button', { name: 'Previous page' });
		await userEvent.tab();
		await userEvent.keyboard('{Enter}');
		await userEvent.keyboard('{Enter}');

		expect(screen.getByRole('status')).toHaveTextContent('Page 1 of 12');
		expect(previous).toBeDisabled();
		expect(screen.getByRole('button', { name: 'Next page' })).toHaveFocus();
	});

	it('hands the focus to a button that mounts as the focused one disables', async () => {
		const { rerender } = render(
			<Stepper aria-label='Zoom'>
				<StepperButton icon='h-bar' aria-label='Zoom out' />
				<StepperValue>50%</StepperValue>
			</Stepper>,
		);

		await userEvent.tab();
		rerender(
			<Stepper aria-label='Zoom'>
				<StepperButton icon='h-bar' aria-label='Zoom out' disabled />
				<StepperValue>25%</StepperValue>
				<StepperButton icon='plus' aria-label='Zoom in' />
			</Stepper>,
		);

		expect(screen.getByRole('button', { name: 'Zoom in' })).toHaveFocus();
	});

	it('leaves the focus alone when a button it is not on disables', async () => {
		const { rerender } = render(
			<Stepper aria-label='Zoom'>
				<StepperButton icon='h-bar' aria-label='Zoom out' />
				<StepperValue>50%</StepperValue>
				<StepperButton icon='plus' aria-label='Zoom in' />
			</Stepper>,
		);

		await userEvent.tab();
		rerender(
			<Stepper aria-label='Zoom'>
				<StepperButton icon='h-bar' aria-label='Zoom out' />
				<StepperValue>50%</StepperValue>
				<StepperButton icon='plus' aria-label='Zoom in' disabled />
			</Stepper>,
		);

		expect(screen.getByRole('button', { name: 'Zoom out' })).toHaveFocus();
	});

	it('ignores presses on a disabled button', async () => {
		const onPress = jest.fn();
		render(
			<Stepper aria-label='Zoom'>
				<StepperButton icon='h-bar' aria-label='Zoom out' disabled onPress={onPress} />
				<StepperValue>50%</StepperValue>
			</Stepper>,
		);

		await userEvent.click(screen.getByRole('button', { name: 'Zoom out' }));

		expect(onPress).not.toHaveBeenCalled();
	});

	it('places the parts of a fragment as segments of the group', () => {
		render(
			<Stepper aria-label='Zoom'>
				<>
					<Position name='back' />
					<Position name='value' />
				</>
				<Position name='forward' />
			</Stepper>,
		);

		expect(screen.getByTestId('back')).toHaveTextContent('first');
		expect(screen.getByTestId('value')).toHaveTextContent('middle');
		expect(screen.getByTestId('forward')).toHaveTextContent('last');
	});

	it('marks only the buttons at their limits as disabled', () => {
		render(<AtTheLimits />);

		const atMin = screen.getByRole('group', { name: 'Zoom, at the minimum' });
		const atMax = screen.getByRole('group', { name: 'Zoom, at the maximum' });

		expect(within(atMin).getByRole('button', { name: 'Zoom out' })).toBeDisabled();
		expect(within(atMin).getByRole('button', { name: 'Zoom in' })).toBeEnabled();
		expect(within(atMax).getByRole('button', { name: 'Zoom out' })).toBeEnabled();
		expect(within(atMax).getByRole('button', { name: 'Zoom in' })).toBeDisabled();
	});

	it.each([
		['small', 'rcx-button--small-square'],
		['medium', 'rcx-button--medium-square'],
		['large', 'rcx-button--large-square'],
	])('sizes the %s group and its buttons together', (size, buttonClass) => {
		render(<Sizes />);

		const group = screen.getByRole('group', { name: `Zoom, ${size}` });
		expect(group).toHaveClass(`rcx-stepper--${size}`);
		for (const button of within(group).getAllByRole('button')) {
			expect(button).toHaveClass(buttonClass);
		}
	});
});
