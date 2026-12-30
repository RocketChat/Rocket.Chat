import { composeStories } from '@storybook/react';
import { screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { createRef } from 'react';

import { render } from '../../testing';
import CardGrid from './CardGrid';
import * as stories from './CardGrid.stories';
import CardGridItem from './CardGridItem';

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story]);

describe('[CardGrid Rendering]', () => {
	test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
		const { container } = render(<Story />);

		const results = await axe(container);
		expect(results).toHaveNoViolations();
	});
});

describe('[CardGrid Props]', () => {
	it('merges className, sets the row height and forwards ref to the grid', () => {
		const ref = createRef<HTMLDivElement>();
		render(
			<CardGrid ref={ref} data-testid='grid' className='custom' minRowHeight={120}>
				<div />
			</CardGrid>,
		);

		const grid = screen.getByTestId('grid');
		expect(grid).toHaveClass('rcx-card-grid', 'custom');
		// oxlint-disable-next-line testing-library/no-node-access -- the cell CardGrid wraps a card in has no role or text of its own to query by
		expect(grid.firstElementChild).toHaveStyle({ minHeight: '120px' });
		expect(ref.current).toBe(grid);
	});

	it('skips null, undefined, and boolean children without rendering empty grid items', () => {
		const showHidden = false;
		const showVisible = true;

		render(
			<CardGrid data-testid='grid'>
				{null}
				{undefined}
				{false}
				{true}
				{showHidden && <div>hidden</div>}
				{showVisible && <div>visible</div>}
				<CardGridItem>item</CardGridItem>
				<div>plain</div>
				{0}
			</CardGrid>,
		);

		const grid = screen.getByTestId('grid');
		// oxlint-disable-next-line testing-library/no-node-access -- the cell CardGrid wraps a card in has no role or text of its own to query by
		expect(grid.children).toHaveLength(4);
		expect(grid).toHaveTextContent('visible');
		expect(grid).toHaveTextContent('item');
		expect(grid).toHaveTextContent('plain');
		expect(grid).toHaveTextContent('0');
	});
});
