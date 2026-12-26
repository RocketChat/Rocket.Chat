import { render } from '@testing-library/react';

import { ScrollArea } from './ScrollArea.native';

const mockScrollView = jest.fn<null, [Record<string, unknown>]>(() => null);

jest.mock('react-native', () => ({ ScrollView: (props: Record<string, unknown>) => mockScrollView(props) }), { virtual: true });

const scrollView = () => mockScrollView.mock.lastCall?.[0] as { onScroll?: (event: unknown) => void; [prop: string]: unknown };

const scrollTo = (y: number) =>
	scrollView().onScroll?.({
		nativeEvent: {
			contentOffset: { x: 0, y },
			contentSize: { width: 100, height: 300 },
			layoutMeasurement: { width: 100, height: 100 },
		},
	});

beforeEach(() => {
	mockScrollView.mockClear();
});

it('scrolls its content from top to bottom unless told otherwise', () => {
	render(<ScrollArea testID='area'>Content</ScrollArea>);
	expect(scrollView()).toMatchObject({ horizontal: false, testID: 'area', children: 'Content' });

	render(<ScrollArea direction='horizontal'>Content</ScrollArea>);
	expect(scrollView()).toMatchObject({ horizontal: true });
});

it('listens to the scroll only when somebody asks for the edges', () => {
	render(<ScrollArea>Content</ScrollArea>);

	expect(scrollView().onScroll).toBeUndefined();
});

it('reports the edges on the first scroll, and then only when one is reached or left', () => {
	const onEdgesChange = jest.fn();
	render(<ScrollArea onEdgesChange={onEdgesChange}>Content</ScrollArea>);

	for (const y of [0, 50, 100, 200]) scrollTo(y);

	expect(onEdgesChange.mock.calls).toEqual([
		[{ top: true, bottom: false, left: true, right: true }],
		[{ top: false, bottom: false, left: true, right: true }],
		[{ top: false, bottom: true, left: true, right: true }],
	]);
});

it.each([
	['pulled past the start', -30, { top: true, bottom: false }],
	['a fraction of a pixel short of the end', 199.6, { top: false, bottom: true }],
	['pulled past the end', 230, { top: false, bottom: true }],
])('touches the edge when %s', (_position, y, edges) => {
	const onEdgesChange = jest.fn();
	render(<ScrollArea onEdgesChange={onEdgesChange}>Content</ScrollArea>);

	scrollTo(y);

	expect(onEdgesChange).toHaveBeenLastCalledWith(expect.objectContaining(edges));
});
