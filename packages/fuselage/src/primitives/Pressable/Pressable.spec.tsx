import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Pressable } from './Pressable';

const renderPressable = Pressable;

it('adds no element around its children', () => {
	const { container } = render(
		<Pressable press={{ onPress: jest.fn(), onLongPress: jest.fn(), disabled: true, role: 'button' }}>
			<span>Tag</span>
		</Pressable>,
	);

	expect(container.innerHTML).toBe('<span>Tag</span>');
});

it('leaves the press to the render element of the frame', async () => {
	const onPress = jest.fn();
	render(
		<Pressable press={{ onPress }}>
			<button type='button' onClick={() => onPress()}>
				Save
			</button>
		</Pressable>,
	);

	await userEvent.click(screen.getByRole('button'));

	expect(onPress).toHaveBeenCalledTimes(1);
});

it('hands its children back as the same element, with no wrapper', () => {
	const child = <span>Tag</span>;
	const { props } = renderPressable({ press: { onPress: jest.fn() }, children: child });

	expect(props.children).toBe(child);
});
