import nameToCharacterMapping from '@rocket.chat/icons';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';

import { Icon } from '.';
import { ariaAndDataAttributes } from '../../helpers/ariaAndDataAttributes';
import { render } from '../../testing';
import { styled } from '../styled';

const Mark = styled(Icon, { size: 'x16', padding: 'x4', variants: { tone: { danger: { color: 'rcx-font-danger' } } } });
const RoundMark = styled(Mark, { borderRadius: 'full' });

describe('Icon', () => {
	it('shows the glyph of its name, hidden from assistive technology', () => {
		render(<Icon name='bell' size='x20' testID='icon' />);

		const icon = screen.getByTestId('icon');
		expect(icon.tagName).toBe('I');
		expect(icon).toHaveTextContent(nameToCharacterMapping.bell);
		expect(icon).toHaveAttribute('aria-hidden', 'true');
		expect(icon).toHaveClass('rcx-icon', 'rcx-icon--name-bell');
	});

	it('gives its frames its glyph and its size', () => {
		render(
			<>
				<Mark name='bell' tone='danger' testID='mark' />
				<RoundMark name='chat' size='x24' testID='round' />
			</>,
		);

		expect(screen.getByTestId('mark')).toHaveTextContent(nameToCharacterMapping.bell);
		expect(screen.getByTestId('mark')).toHaveStyle({ fontSize: '1rem' });
		expect(screen.getByTestId('round')).toHaveTextContent(nameToCharacterMapping.chat);
		expect(screen.getByTestId('round')).toHaveStyle({ fontSize: '1.5rem' });
	});

	it('follows its name', () => {
		const { rerender } = render(<Mark name='bell' testID='mark' />);
		rerender(<Mark name='bell-off' testID='mark' />);

		expect(screen.getByTestId('mark')).toHaveTextContent(nameToCharacterMapping['bell-off']);
		expect(screen.getByTestId('mark')).toHaveClass('rcx-icon--name-bell-off');
		expect(screen.getByTestId('mark')).not.toHaveClass('rcx-icon--name-bell');
	});

	it('keeps the classes of its caller after its own', () => {
		render(<Mark name='bell' className='mine' testID='mark' />);

		expect(screen.getByTestId('mark').className).toMatch(/ rcx-icon mine$/);
	});

	it('is hidden from assistive technology unless its caller sets `aria-hidden`, to undefined included', () => {
		render(
			<>
				<Mark name='bell' role='img' />
				<Mark name='bell' role='img' aria-hidden={undefined} testID='shown' />
			</>,
		);

		expect(screen.getAllByRole('img')).toEqual([screen.getByTestId('shown')]);
		expect(screen.getByTestId('shown')).not.toHaveAttribute('aria-hidden');
	});

	it('gives its element what its caller gives it', async () => {
		const ref = createRef<HTMLElement>();
		const onClick = jest.fn();
		render(
			<Mark
				name='bell'
				{...ariaAndDataAttributes({ 'aria-label': 'Notifications', 'aria-hidden': false })}
				ref={ref}
				role='img'
				title='Alerts'
				onClick={onClick}
			/>,
		);

		const icon = screen.getByRole('img', { name: 'Notifications' });
		await userEvent.click(icon);

		expect(icon.tagName).toBe('I');
		expect(icon).toHaveTextContent(nameToCharacterMapping.bell);
		expect(icon).toHaveAttribute('title', 'Alerts');
		expect(ref.current).toBe(icon);
		expect(onClick).toHaveBeenCalledTimes(1);
	});

	it('is a box with a color to its frames, and not a text', () => {
		const declare = () => ({
			// @ts-expect-error an icon has a size, not a font
			font: styled(Icon, { fontSize: 14 }),
			// @ts-expect-error a name is given where the icon is rendered
			name: styled(Icon, { name: 'bell' }),
			// @ts-expect-error a title is given where the icon is rendered
			title: styled(Icon, { title: 'Alerts' }),
			// @ts-expect-error a ref is given where the icon is rendered
			ref: styled(Icon, { ref: createRef<HTMLElement>() }),
			// @ts-expect-error an icon draws its own element
			element: styled(Icon, { render: 'span' }),
			// @ts-expect-error a frame doesn't change what a name stands for
			names: styled(Icon, { variants: { name: { bell: { padding: 'x4' } } } }),
			// @ts-expect-error a frame doesn't change the scale
			scale: styled(Icon, { variants: { size: { big: { padding: 'x4' } } } }),
		});

		expect(declare).toBeDefined();
	});

	it('takes a name and a step of the scale where it is rendered', () => {
		const show = () => ({
			// @ts-expect-error a size is a step of the scale
			size: <Icon name='bell' size='x17' />,
			// @ts-expect-error an icon has a name
			name: <Icon size='x16' />,
			// @ts-expect-error an icon draws its own element
			element: <Icon name='bell' render={<span />} />,
			// @ts-expect-error an icon has no children
			children: <Icon name='bell'>bell</Icon>,
		});

		expect(show).toBeDefined();
	});
});
