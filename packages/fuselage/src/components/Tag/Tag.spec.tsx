import { composeStories } from '@storybook/react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import Tag from './Tag';
import * as stories from './Tag.stories';
import { render } from '../../testing';

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story]);

describe('[Tag Rendering]', () => {
	test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
		const { container } = render(<Story />);

		const results = await axe(container);
		expect(results).toHaveNoViolations();
	});

	test('applies the pill modifier when pill is set', () => {
		render(
			<Tag pill data-testid='tag'>
				john.doe
			</Tag>,
		);
		const tag = screen.getByTestId('tag');

		expect(tag).toHaveClass('rcx-tag', 'rcx-tag--pill');
	});

	test('does not apply the pill modifier by default', () => {
		render(<Tag data-testid='tag'>john.doe</Tag>);
		const tag = screen.getByTestId('tag');

		expect(tag).toHaveClass('rcx-tag');
		expect(tag).not.toHaveClass('rcx-tag--pill');
	});

	test('takes the regular weight at the medium and large sizes', () => {
		render(
			<>
				<Tag medium weight='regular' data-testid='medium'>
					john.doe
				</Tag>
				<Tag large weight='regular' data-testid='large'>
					john.doe
				</Tag>
				<Tag medium data-testid='bold'>
					john.doe
				</Tag>
			</>,
		);

		expect(screen.getByTestId('medium')).toHaveClass('rcx-tag--medium', 'rcx-tag--regular');
		expect(screen.getByTestId('large')).toHaveClass('rcx-tag--large', 'rcx-tag--regular');
		expect(screen.getByTestId('bold')).not.toHaveClass('rcx-tag--regular');
	});

	test('stays bold at the default size, which has no regular weight', () => {
		render(
			<Tag weight='regular' data-testid='tag'>
				john.doe
			</Tag>,
		);

		expect(screen.getByTestId('tag')).not.toHaveClass('rcx-tag--regular');
	});

	test('renders a span by default and a link with href', () => {
		const { rerender } = render(<Tag>john.doe</Tag>);
		expect(screen.getByText('john.doe').parentElement?.tagName).toBe('SPAN');

		rerender(<Tag href='#'>john.doe</Tag>);
		expect(screen.getByRole('link', { name: 'john.doe' })).toHaveClass('rcx-tag--clickable');
	});

	test('only a link takes href', () => {
		const button = (
			// @ts-expect-error a button is not a link
			<Tag is='button' href='#'>
				7 days
			</Tag>
		);
		const span = (
			// @ts-expect-error neither is a span
			<Tag is='span' href='#'>
				john.doe
			</Tag>
		);
		const link = (
			<Tag is='a' href='#'>
				john.doe
			</Tag>
		);

		render(
			<>
				{button}
				{span}
				{link}
			</>,
		);

		expect(screen.getAllByRole('link')).toHaveLength(1);
	});

	test('renders a clickable button that does not submit forms', () => {
		render(<Tag is='button'>7 days</Tag>);
		const tag = screen.getByRole('button', { name: '7 days' });

		expect(tag).toHaveAttribute('type', 'button');
		expect(tag).toHaveClass('rcx-tag', 'rcx-tag--button', 'rcx-tag--clickable');
	});

	test('works as a toggle with aria-pressed, from the pointer and the keyboard', async () => {
		const onPress = jest.fn();
		render(
			<Tag is='button' aria-pressed onPress={onPress}>
				7 days
			</Tag>,
		);
		const tag = screen.getByRole('button', { name: '7 days', pressed: true });

		await userEvent.click(tag);
		tag.focus();
		await userEvent.keyboard('{Enter}');

		expect(onPress).toHaveBeenCalledTimes(2);
	});

	test('disables the button when disabled', async () => {
		const onPress = jest.fn();
		render(
			<Tag is='button' disabled onPress={onPress}>
				7 days
			</Tag>,
		);
		const tag = screen.getByRole('button', { name: '7 days' });

		expect(tag).toBeDisabled();
		expect(tag).toHaveClass('rcx-tag--disabled');
		expect(tag).not.toHaveClass('rcx-tag--clickable');

		await userEvent.click(tag);
		expect(onPress).not.toHaveBeenCalled();
	});

	test('keeps the disabled look on a disabled link, which still answers a press', () => {
		render(
			<Tag href='#' disabled>
				john.doe
			</Tag>,
		);
		const tag = screen.getByRole('link', { name: 'john.doe' });

		expect(tag).toHaveClass('rcx-tag--disabled', 'rcx-tag--clickable');
	});

	test('marks a span with onPress as clickable', () => {
		render(<Tag onPress={() => undefined}>john.doe</Tag>);
		const tag = screen.getByText('john.doe').parentElement;

		expect(tag?.tagName).toBe('SPAN');
		expect(tag).toHaveClass('rcx-tag--clickable');
	});
});
