import { css } from '@rocket.chat/css-in-js';
import { fireEvent, screen } from '@testing-library/react';

import { render } from '../../testing';
import { Box } from '../Box';
import AnimatedVisibility from './AnimatedVisibility';

const cssClassCount = (element: Element | null) =>
	(element?.className ?? '').split(' ').filter((name) => name.startsWith('rcx-css-')).length;

describe('[AnimatedVisibility Component]', () => {
	it('renders nothing while hidden', () => {
		render(
			<AnimatedVisibility visibility={AnimatedVisibility.HIDDEN}>
				<Box>Content</Box>
			</AnimatedVisibility>,
		);

		expect(screen.queryByText('Content')).not.toBeInTheDocument();
	});

	it('unmounts a Box child once its hiding animation ends', () => {
		const { rerender } = render(
			<AnimatedVisibility visibility={AnimatedVisibility.VISIBLE}>
				<Box>Content</Box>
			</AnimatedVisibility>,
		);

		rerender(
			<AnimatedVisibility visibility={AnimatedVisibility.HIDDEN}>
				<Box>Content</Box>
			</AnimatedVisibility>,
		);

		const content = screen.getByText('Content');
		expect(content).toHaveClass('rcx-animated-visibility--hiding');

		fireEvent.animationEnd(content);

		expect(screen.queryByText('Content')).not.toBeInTheDocument();
	});

	it('mounts a Box child again when it becomes visible after hiding', () => {
		const { rerender } = render(
			<AnimatedVisibility visibility={AnimatedVisibility.VISIBLE}>
				<Box>Content</Box>
			</AnimatedVisibility>,
		);

		rerender(
			<AnimatedVisibility visibility={AnimatedVisibility.HIDDEN}>
				<Box>Content</Box>
			</AnimatedVisibility>,
		);
		fireEvent.animationEnd(screen.getByText('Content'));

		rerender(
			<AnimatedVisibility visibility={AnimatedVisibility.VISIBLE}>
				<Box>Content</Box>
			</AnimatedVisibility>,
		);

		const content = screen.getByText('Content');
		fireEvent.animationEnd(content);

		expect(content).toBeInTheDocument();
	});

	it('keeps a string className of the child', () => {
		render(
			<AnimatedVisibility visibility={AnimatedVisibility.VISIBLE}>
				<Box data-testid='child' className='own' />
			</AnimatedVisibility>,
		);

		expect(screen.getByTestId('child')).toHaveClass('own', 'rcx-animated-visibility--visible');
	});

	it('keeps a css function className of the child', () => {
		render(
			<AnimatedVisibility visibility={AnimatedVisibility.VISIBLE}>
				<Box
					data-testid='child'
					className={css`
						color: red;
					`}
				/>
			</AnimatedVisibility>,
		);

		expect(screen.getByTestId('child').className).not.toMatch(/=>|function/);
		// The child's own css class, and the component's
		expect(cssClassCount(screen.getByTestId('child'))).toBe(1);
		expect(screen.getByTestId('child')).toHaveClass('rcx-animated-visibility--visible');
	});

	it('keeps an array className of the child', () => {
		render(
			<AnimatedVisibility visibility={AnimatedVisibility.VISIBLE}>
				<Box
					data-testid='child'
					className={[
						'own',
						css`
							color: red;
						`,
					]}
				/>
			</AnimatedVisibility>,
		);

		expect(screen.getByTestId('child')).toHaveClass('own');
		expect(screen.getByTestId('child').className).not.toMatch(/=>|function/);
		// The child's own css class, and the component's
		expect(cssClassCount(screen.getByTestId('child'))).toBe(1);
		expect(screen.getByTestId('child')).toHaveClass('rcx-animated-visibility--visible');
	});

	it('runs the child onAnimationEnd and still hides once the animation ends', () => {
		const onAnimationEnd = jest.fn();
		const { rerender } = render(
			<AnimatedVisibility visibility={AnimatedVisibility.VISIBLE}>
				<Box data-testid='child' onAnimationEnd={onAnimationEnd} />
			</AnimatedVisibility>,
		);

		rerender(
			<AnimatedVisibility visibility={AnimatedVisibility.HIDDEN}>
				<Box data-testid='child' onAnimationEnd={onAnimationEnd} />
			</AnimatedVisibility>,
		);
		expect(screen.getByTestId('child')).toBeInTheDocument();

		fireEvent.animationEnd(screen.getByTestId('child'));

		expect(onAnimationEnd).toHaveBeenCalledTimes(1);
		expect(screen.queryByTestId('child')).not.toBeInTheDocument();
	});
});
