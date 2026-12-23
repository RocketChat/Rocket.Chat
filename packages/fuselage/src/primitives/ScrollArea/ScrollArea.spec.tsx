import { fireEvent, render, screen } from '@testing-library/react';

import { ScrollArea } from '..';
import type { ScrollAreaContract } from './ScrollArea.contract';

const area = () => screen.getByTestId('area');

const scrollTo = (element: Element, scrollTop: number) => {
	element.scrollTop = scrollTop;
	fireEvent.scroll(element);
};

/** Gives an element a height to scroll in, which jsdom does not lay out. */
const layOut = (element: Element, { height, content }: { height: number; content: number }) => {
	Object.defineProperties(element, { clientHeight: { value: height }, scrollHeight: { value: content } });
};

beforeEach(() => {
	jest.useFakeTimers();
});

afterEach(() => {
	jest.useRealTimers();
});

it('scrolls its content from top to bottom unless told otherwise', () => {
	render(
		<>
			<ScrollArea testID='area'>Content</ScrollArea>
			<ScrollArea testID='sideways' direction='horizontal' className='mine'>
				Content
			</ScrollArea>
		</>,
	);

	// The stylesheet that scrolls them is not loaded in jsdom; the characterization of Modal reads the style in a browser
	expect(area()).toHaveClass('rcx-scrollable--vertical');
	expect(screen.getByTestId('sideways')).toHaveClass('mine', 'rcx-scrollable--horizontal');
});

it('reports the edges on the first scroll, and then only when one is reached or left', () => {
	const onEdgesChange = jest.fn();
	render(
		<ScrollArea testID='area' onEdgesChange={onEdgesChange}>
			Content
		</ScrollArea>,
	);
	layOut(area(), { height: 100, content: 300 });

	for (const scrollTop of [0, 50, 100, 200]) {
		scrollTo(area(), scrollTop);
		jest.runAllTimers();
	}

	expect(onEdgesChange.mock.calls).toEqual([
		[{ top: true, bottom: false, left: true, right: true }],
		[{ top: false, bottom: false, left: true, right: true }],
		[{ top: false, bottom: true, left: true, right: true }],
	]);
});

it('reports where a continuous scroll ends', () => {
	const onEdgesChange = jest.fn();
	render(
		<ScrollArea testID='area' onEdgesChange={onEdgesChange}>
			Content
		</ScrollArea>,
	);
	layOut(area(), { height: 100, content: 300 });

	scrollTo(area(), 50);
	scrollTo(area(), 200);
	expect(onEdgesChange).toHaveBeenCalledTimes(1);

	jest.runAllTimers();
	expect(onEdgesChange).toHaveBeenLastCalledWith({ top: false, bottom: true, left: true, right: true });
});

it('leaves the scroll to an `onScroll` of its own', () => {
	const onScroll = jest.fn();
	const onEdgesChange = jest.fn();
	render(
		<ScrollArea testID='area' onScroll={onScroll} onEdgesChange={onEdgesChange}>
			Content
		</ScrollArea>,
	);

	scrollTo(area(), 0);

	expect(onScroll).toHaveBeenCalledTimes(1);
	expect(onEdgesChange).not.toHaveBeenCalled();
});

it('declares a neutral contract', () => {
	const contract: ScrollAreaContract = { direction: 'horizontal', onEdgesChange: () => undefined, testID: 'area' };
	// @ts-expect-error React Native scrolls one axis
	const both: ScrollAreaContract = { direction: 'both' };
	// @ts-expect-error `className` is a web attribute
	const withClassName: ScrollAreaContract = { className: 'mine' };

	expect([contract, both, withClassName]).toHaveLength(3);
});
