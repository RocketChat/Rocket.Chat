import { composeStories } from '@storybook/react';
import { screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { useState } from 'react';

import * as stories from './NavBar.stories.js';
import NavBarGroup from './NavBarGroup.js';
import NavBarSection from './NavBarSection.js';
import { render } from '../../testing.js';

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story]);

describe('[NavBar Component]', () => {
	test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
		const { container } = render(<Story />);

		const results = await axe(container);
		expect(results).toHaveNoViolations();
	});

	it('keeps a group mounted when a group before it appears', () => {
		const Counter = () => {
			const [count] = useState(() => Math.random());
			return <span data-testid='counter'>{count}</span>;
		};
		const Section = ({ withFirst }: { withFirst: boolean }) => (
			<NavBarSection>
				{withFirst && <NavBarGroup aria-label='first' />}
				<NavBarGroup aria-label='second'>
					<Counter />
				</NavBarGroup>
			</NavBarSection>
		);

		const { rerender } = render(<Section withFirst={false} />);
		const before = screen.getByTestId('counter').textContent;

		rerender(<Section withFirst />);

		expect(screen.getByTestId('counter').textContent).toBe(before);
	});
});
