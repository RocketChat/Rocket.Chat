import { composeStories } from '@storybook/react';
import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { useState } from 'react';

import { render } from '../../testing.js';
import { StepperButton, StepperValue } from '../Stepper/index.js';
import StepperCollapsed from './StepperCollapsed.js';
import * as stories from './StepperCollapsed.stories.js';

const { Default, Expanded, Disabled } = composeStories(stories);

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story]);

const trigger = () => screen.getByRole('button', { name: 'Zoom', hidden: true });
const stepper = () => screen.getByRole('group', { name: 'Zoom', hidden: true });

// oxlint-disable-next-line testing-library/no-node-access -- Testing Library's queries ignore `inert`, which is what hides each part
const isInert = (element: Element) => element.closest('[inert]') !== null;

describe('[StepperCollapsed Component]', () => {
	test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
		const { container } = render(<Story />);

		const results = await axe(container);
		expect(results).toHaveNoViolations();
	});

	it('starts as a collapsed button that controls the stepper', () => {
		render(<Default />);

		expect(trigger()).toHaveAttribute('aria-expanded', 'false');
		expect(trigger()).toHaveAttribute('aria-controls');
		expect(isInert(trigger())).toBe(false);
		expect(isInert(stepper())).toBe(true);
		expect(isInert(screen.getByRole('button', { name: 'Reset zoom', hidden: true }))).toBe(true);
	});

	it('expands the stepper and the extra control when the button is pressed', async () => {
		render(<Default />);

		await userEvent.click(trigger());

		expect(trigger()).toHaveAttribute('aria-expanded', 'true');
		expect(isInert(trigger())).toBe(true);
		expect(isInert(stepper())).toBe(false);
		expect(isInert(screen.getByRole('button', { name: 'Reset zoom' }))).toBe(false);
	});

	it('moves the focus to the step-up button when expanded with the keyboard', async () => {
		render(<Default />);

		await userEvent.tab();
		expect(trigger()).toHaveFocus();
		await userEvent.keyboard('{Enter}');

		expect(screen.getByRole('button', { name: 'Zoom in' })).toHaveFocus();
	});

	it('moves the focus without scrolling the page', async () => {
		const focus = jest.spyOn(HTMLElement.prototype, 'focus');
		render(<Default />);

		await userEvent.click(trigger());
		await userEvent.click(screen.getByRole('button', { name: 'Reset zoom' }));

		// Clicking focuses the pressed button too, with no options
		const ownCalls = focus.mock.calls.filter((args) => args.length > 0);
		expect(ownCalls).toEqual([[{ preventScroll: true }], [{ preventScroll: true }]]);
		focus.mockRestore();
	});

	it('places the extra control before the stepper', async () => {
		render(<Default />);

		await userEvent.click(trigger());

		expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual([
			'Zoom',
			'Reset zoom',
			'Zoom out',
			'Zoom in',
		]);
	});

	it('moves the focus to the step-down button when step-up is disabled', async () => {
		const AtTheMaximum = () => {
			const [expanded, setExpanded] = useState(false);

			return (
				<StepperCollapsed icon='magnifier' aria-label='Zoom' expanded={expanded} onExpandedChange={setExpanded}>
					<StepperButton icon='h-bar' aria-label='Zoom out' />
					<StepperValue>200%</StepperValue>
					<StepperButton icon='plus' aria-label='Zoom in' disabled />
				</StepperCollapsed>
			);
		};
		render(<AtTheMaximum />);

		await userEvent.click(trigger());

		expect(screen.getByRole('button', { name: 'Zoom out' })).toHaveFocus();
	});

	it('moves the focus to a step-up button that mounts as the stepper expands', async () => {
		const Lazy = () => {
			const [expanded, setExpanded] = useState(false);

			return (
				<StepperCollapsed icon='magnifier' aria-label='Zoom' expanded={expanded} onExpandedChange={setExpanded}>
					<StepperButton icon='h-bar' aria-label='Zoom out' />
					<StepperValue>100%</StepperValue>
					{expanded && <StepperButton icon='plus' aria-label='Zoom in' />}
				</StepperCollapsed>
			);
		};
		render(<Lazy />);

		await userEvent.click(trigger());

		expect(screen.getByRole('button', { name: 'Zoom in' })).toHaveFocus();
	});

	it('stays folded while disabled', async () => {
		render(<Disabled />);

		expect(trigger()).toBeDisabled();
		await userEvent.click(trigger());

		expect(trigger()).toHaveAttribute('aria-expanded', 'false');
		expect(isInert(stepper())).toBe(true);
	});

	it('stays expanded on Escape', async () => {
		render(<Default />);

		await userEvent.click(trigger());
		await userEvent.keyboard('{Escape}');

		expect(trigger()).toHaveAttribute('aria-expanded', 'true');
		expect(screen.getByRole('button', { name: 'Zoom in' })).toHaveFocus();
	});

	it('steps the value once expanded', async () => {
		render(<Default />);

		await userEvent.click(trigger());
		await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }));

		expect(screen.getByRole('status')).toHaveTextContent('125%');
	});

	it('starts expanded without taking the focus', () => {
		render(<Expanded />);

		expect(trigger()).toHaveAttribute('aria-expanded', 'true');
		expect(screen.getByRole('button', { name: 'Zoom in' })).not.toHaveFocus();
	});

	describe('when the caller expands it', () => {
		const Zoom = ({
			expanded,
			onExpandedChange = () => undefined,
		}: {
			expanded: boolean;
			onExpandedChange?: (expanded: boolean) => void;
		}) => (
			<>
				<StepperCollapsed icon='magnifier' aria-label='Zoom' expanded={expanded} onExpandedChange={onExpandedChange}>
					<StepperButton icon='h-bar' aria-label='Zoom out' />
					<StepperValue>100%</StepperValue>
					<StepperButton icon='plus' aria-label='Zoom in' />
				</StepperCollapsed>
				<button type='button'>Elsewhere</button>
			</>
		);
		const elsewhere = () => screen.getByRole('button', { name: 'Elsewhere' });

		it('leaves the focus where it is', () => {
			const { rerender } = render(<Zoom expanded={false} />);
			elsewhere().focus();

			rerender(<Zoom expanded />);

			expect(elsewhere()).toHaveFocus();
		});

		it('leaves the focus where it is after an earlier press it ignored', async () => {
			const { rerender } = render(<Zoom expanded={false} />);
			await userEvent.click(trigger());
			await userEvent.click(elsewhere());

			rerender(<Zoom expanded />);

			expect(elsewhere()).toHaveFocus();
		});

		it('moves the focus in when it accepts a press later, while the button still has the focus', async () => {
			const { rerender } = render(<Zoom expanded={false} />);
			await userEvent.tab();
			await userEvent.keyboard('{Enter}');

			rerender(<Zoom expanded />);

			expect(screen.getByRole('button', { name: 'Zoom in' })).toHaveFocus();
		});
	});

	it('returns the focus to the button when the caller collapses it from inside', async () => {
		render(<Default />);

		await userEvent.click(trigger());
		await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
		await userEvent.click(screen.getByRole('button', { name: 'Reset zoom' }));

		expect(trigger()).toHaveAttribute('aria-expanded', 'false');
		expect(trigger()).toHaveFocus();
		expect(isInert(stepper())).toBe(true);
		expect(screen.getByRole('status', { hidden: true })).toHaveTextContent('100%');
	});

	it('asks the caller to expand when the button is pressed', async () => {
		const onExpandedChange = jest.fn();
		render(<Default onExpandedChange={onExpandedChange} />);

		await userEvent.click(trigger());

		expect(onExpandedChange.mock.calls).toEqual([[true]]);
	});
});
