import { composeStories } from '@storybook/react';
import { screen } from '@testing-library/react';
import { axe } from 'jest-axe';

import { render } from '../../testing';
import SearchInput from './SearchInput';
import * as stories from './SearchInput.stories';

const { Default } = composeStories(stories);

describe('[SearchInput Component]', () => {
	it('%s should have no a11y violations', async () => {
		const { container } = render(<Default />);

		const results = await axe(container);
		expect(results).toHaveNoViolations();
	});

	it('keeps type="search" when spread props carry another type', () => {
		const props = { type: 'text' };
		render(<SearchInput {...props} aria-label='Search' />);

		expect(screen.getByLabelText('Search')).toHaveAttribute('type', 'search');
	});
});
