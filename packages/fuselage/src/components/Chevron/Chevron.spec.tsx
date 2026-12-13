import { composeStories } from '@storybook/react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import Chevron from './Chevron';
import * as stories from './Chevron.stories';
import { render } from '../../testing';

const { Default } = composeStories(stories);

describe('[Chevron Component]', () => {
	it('renders without crashing', () => {
		render(<Default data-testid='chevron' />);
		expect(screen.getByTestId('chevron')).toHaveClass('rcx-chevron');
	});
});

describe('[Chevron press]', () => {
	it('calls onPress on a click', async () => {
		const onPress = jest.fn();
		render(<Chevron onPress={onPress} testID='chevron' />);

		await userEvent.click(screen.getByTestId('chevron'));
		expect(onPress).toHaveBeenCalledTimes(1);
	});
});
