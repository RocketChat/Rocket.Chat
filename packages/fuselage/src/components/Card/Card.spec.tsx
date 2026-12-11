import { composeStories } from '@storybook/react';
import { screen } from '@testing-library/react';
import { axe } from 'jest-axe';

import * as stories from './Card.stories';
import CardBody from './CardBody';
import { render } from '../../testing';
import { FlexContainer } from '../Flex';

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story]);

describe('[Card Rendering]', () => {
	test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
		const { container } = render(<Story />);

		const results = await axe(container);
		expect(results).toHaveNoViolations();
	});
});

describe('[CardBody under a FlexContainer]', () => {
	it('keeps the direction it states over the container default', () => {
		render(
			<FlexContainer direction='row'>
				<CardBody data-testid='body' flexDirection='column'>
					<span>One</span>
				</CardBody>
			</FlexContainer>,
		);

		expect(getComputedStyle(screen.getByTestId('body')).flexDirection).toBe('column');
	});
});
