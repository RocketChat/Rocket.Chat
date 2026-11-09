import { composeStories } from '@storybook/react';
import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import Text from './Text.js';
import * as stories from './Text.stories.js';
import { render } from '../../testing.js';

const { Default, Semantic } = composeStories(stories);

describe('[Text Component]', () => {
	it('renders without crashing', () => {
		render(<Default />);

		expect(screen.getByText('The quick brown fox jumps over the lazy dog')).toBeInTheDocument();
	});

	it('renders a div by default', () => {
		const { container } = render(<Default />);
		expect(container.firstElementChild?.tagName).toBe('DIV');
	});

	it('renders the element passed in is', () => {
		render(<Semantic />);
		expect(screen.getByRole('heading', { level: 2, name: 'Section title' })).toBeInTheDocument();
		expect(screen.getByText('A paragraph under the title.').tagName).toBe('P');
	});

	it('maps its variations to classes', () => {
		render(
			<Text fontScale='p2m' color='hint' truncate className='extra'>
				text
			</Text>,
		);
		expect(screen.getByText('text')).toHaveClass(
			'rcx-text',
			'rcx-text--font-scale-p2m',
			'rcx-text--color-hint',
			'rcx-text--truncate',
			'extra',
		);
	});

	it('maps breakWords to its class', () => {
		render(<Text breakWords>text</Text>);
		expect(screen.getByText('text')).toHaveClass('rcx-text--break-words');
	});

	it('adds no variation classes without variations', () => {
		render(<Text>text</Text>);
		const classes = [...screen.getByText('text').classList].filter((name) => name.startsWith('rcx-'));
		expect(classes).toEqual(['rcx-text']);
	});

	it('forwards DOM attributes', () => {
		render(
			<Text is='label' htmlFor='input' id='label'>
				Name
			</Text>,
		);
		expect(screen.getByText('Name')).toHaveAttribute('for', 'input');
		expect(screen.getByText('Name')).toHaveAttribute('id', 'label');
	});
});

describe('[Text press and testID]', () => {
	it('calls onPress on a click and renders the testID as data-testid', async () => {
		const onPress = jest.fn();
		render(
			<Text is='span' onPress={onPress} testID='text'>
				Hello
			</Text>,
		);

		await userEvent.click(screen.getByTestId('text'));
		expect(onPress).toHaveBeenCalledTimes(1);
		expect(screen.getByTestId('text')).not.toHaveAttribute('onPress');
	});
});
