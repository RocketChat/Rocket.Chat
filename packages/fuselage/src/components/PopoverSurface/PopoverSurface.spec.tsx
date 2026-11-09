import { composeStories } from '@storybook/react';

import * as stories from './PopoverSurface.stories.js';
import { render } from '../../testing.js';

const { Default, HalfScreen, Flush } = composeStories(stories);

const surface = (container: HTMLElement) => container.querySelector('.rcx-tile') as Element;

describe('[PopoverSurface Component]', () => {
	it('renders a raised, scrolling column', () => {
		const { container } = render(<Default />);
		expect(surface(container)).toHaveClass('rcx-tile--elevation-2');
		expect(getComputedStyle(surface(container))).toMatchObject({ display: 'flex', flexDirection: 'column', overflow: 'auto' });
	});

	it('sits lower at elevation 1', () => {
		const { container } = render(<Default elevation='1' />);
		expect(surface(container)).toHaveClass('rcx-tile--elevation-1');
	});

	it('caps the height at half the viewport', () => {
		const { container } = render(<HalfScreen />);
		expect(surface(container)).toHaveClass('rcx-popover-surface--max-height-half-screen');
	});

	it('drops the block padding when flush', () => {
		const padded = surface(render(<Default />).container).className;
		const flush = surface(render(<Flush />).container).className;
		expect(flush).not.toBe(padded);
	});
});
