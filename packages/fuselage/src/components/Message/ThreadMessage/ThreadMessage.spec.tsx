import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import ThreadMessage from './ThreadMessage.js';
import { render } from '../../../testing.js';

it('renders without crashing', () => {
	render(<ThreadMessage data-testid='thread' />);
	expect(screen.getByTestId('thread')).toHaveClass('rcx-message-thread');
});

it('sets testID as data-testid on the row', () => {
	render(<ThreadMessage testID='thread' />);
	expect(screen.getByTestId('thread')).toHaveClass('rcx-message-thread');
});

it('calls onPress when the row is clicked', async () => {
	const onPress = jest.fn();
	render(<ThreadMessage testID='thread' onPress={onPress} />);
	await userEvent.click(screen.getByTestId('thread'));
	expect(onPress).toHaveBeenCalledTimes(1);
});
