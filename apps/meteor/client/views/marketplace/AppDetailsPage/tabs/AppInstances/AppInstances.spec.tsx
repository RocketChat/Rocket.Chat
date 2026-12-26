import { mockAppRoot } from '@rocket.chat/mock-providers';
import { composeStories } from '@storybook/react';
import { render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';

import AppInstances from './AppInstances';
import * as stories from './AppInstances.stories';

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story]);

test.each(testCases)('AppInstances should have no a11y violations', async (_storyname, Story) => {
	const { container } = render(<Story />, { wrapper: mockAppRoot().build() });

	// Today we do not have exactly a pattern to handle menu cells that don't have a header
	const results = await axe(container, { rules: { 'empty-table-header': { enabled: false } } });

	expect(results).toHaveNoViolations();
});

it('shows the title of the instance menu in the language of the user', async () => {
	render(<AppInstances id='app-id' />, {
		wrapper: mockAppRoot()
			.withEndpoint('GET', '/apps/:id/status', () => ({
				status: 'disabled',
				clusterStatus: [{ instanceId: 'instance-id', status: 'disabled' }] as any,
			}))
			.withTranslations('en', 'core', { More_actions: 'Mais ações' })
			.build(),
	});

	expect(await screen.findByRole('button', { name: 'Mais ações' })).toBeInTheDocument();
});
