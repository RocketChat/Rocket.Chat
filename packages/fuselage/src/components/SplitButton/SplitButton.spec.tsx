import { composeStories } from '@storybook/react';
import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { useContext } from 'react';

import SplitButton from './SplitButton.js';
import * as stories from './SplitButton.stories.js';
import SplitButtonTrigger from './SplitButtonTrigger.js';
import { render } from '../../testing.js';
import { SegmentContext } from '../Button/SegmentContext.js';
import { IconButton } from '../Button/index.js';

const { Default, Danger, Disabled, Variants } = composeStories(stories);

const Position = ({ name }: { name: string }) => <span data-testid={name}>{useContext(SegmentContext)?.position}</span>;

const paintOf = (element: HTMLElement) => {
	const { color, backgroundColor, borderColor } = getComputedStyle(element);
	return { color, backgroundColor, borderColor };
};

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story]);

describe('[SplitButton Component]', () => {
	test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
		const { container } = render(<Story />);

		const results = await axe(container);
		expect(results).toHaveNoViolations();
	});

	it('renders a named group with the menu trigger and the action', () => {
		render(<Default />);

		expect(screen.getByRole('group', { name: 'Microphone' })).toHaveClass('rcx-split-button');
		const trigger = screen.getByRole('button', { name: 'Audio settings' });
		expect(trigger).toHaveAttribute('aria-haspopup', 'true');
		expect(trigger).toHaveClass('rcx-split-button__trigger');
		expect(screen.getByRole('button', { name: 'Microphone' })).toHaveAttribute('aria-pressed', 'true');
	});

	it('toggles the action without opening the menu', async () => {
		render(<Default />);

		await userEvent.click(screen.getByRole('button', { name: 'Microphone' }));

		expect(screen.getByRole('button', { name: 'Microphone' })).toHaveAttribute('aria-pressed', 'false');
		expect(screen.queryByRole('menu')).not.toBeInTheDocument();
	});

	it('opens the menu from the trigger', async () => {
		render(<Default />);

		const trigger = screen.getByRole('button', { name: 'Audio settings' });
		await userEvent.click(trigger);

		expect(screen.getByRole('menu')).toBeInTheDocument();
		expect(trigger).toHaveAttribute('aria-expanded', 'true');
	});

	it('paints a disabled trigger like the disabled action next to it', () => {
		render(<Disabled />);

		const action = screen.getByRole('button', { name: 'Send' });
		const trigger = screen.getByRole('button', { name: 'Send options' });
		expect(paintOf(trigger)).toEqual(paintOf(action));
	});

	it('paints a disabled trigger like the disabled action next to it in a colored group', () => {
		render(
			<SplitButton danger aria-label='Leave call'>
				<SplitButtonTrigger variant='secondary' size='small' disabled icon='chevron-up' aria-label='Leave options' />
				<IconButton variant='secondary-danger' size='small' disabled icon='phone-off' aria-label='Leave call' />
			</SplitButton>,
		);

		const action = screen.getByRole('button', { name: 'Leave call' });
		const trigger = screen.getByRole('button', { name: 'Leave options' });
		expect(paintOf(trigger)).toEqual(paintOf(action));
	});

	it('marks the group as danger', () => {
		render(<Danger />);

		expect(screen.getByRole('group', { name: 'Leave call' })).toHaveClass('rcx-split-button--danger');
	});

	it.each([
		['Leave call', 'danger'],
		['Raise hand', 'warning'],
		['Answer call', 'success'],
		['Camera', 'primary'],
	])('marks the %s group as %s', (name, variant) => {
		render(<Variants />);

		expect(screen.getByRole('group', { name })).toHaveClass(`rcx-split-button--${variant}`);
	});

	it('places the controls of a fragment as controls of the group', () => {
		render(
			<SplitButton aria-label='Group'>
				<>
					<Position name='a' />
					<Position name='b' />
				</>
				<Position name='c' />
			</SplitButton>,
		);

		expect(screen.getByTestId('a')).toHaveTextContent('first');
		expect(screen.getByTestId('b')).toHaveTextContent('middle');
		expect(screen.getByTestId('c')).toHaveTextContent('last');
	});
});
