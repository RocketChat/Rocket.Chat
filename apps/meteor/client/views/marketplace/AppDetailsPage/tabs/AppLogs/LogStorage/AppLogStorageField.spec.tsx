import { mockAppRoot } from '@rocket.chat/mock-providers';
import { composeStories } from '@storybook/react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import AppLogStorageField from './AppLogStorageField';
import * as stories from './AppLogStorageField.stories';
import AppLogStorageFieldWithData from './AppLogStorageFieldWithData';

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story]);

const withTranslations = () =>
	mockAppRoot().withTranslations('en', 'core', {
		App_log_storage: 'Logs to store',
		App_log_storage_policy_all: 'All',
		App_log_storage_policy_errors: 'Errors only',
		App_log_storage_policy_none: 'None',
	});

test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
	const { container } = render(<Story />, { wrapper: mockAppRoot().build() });

	// Fuselage's `Select` is not yet a11y compliant
	const results = await axe(container, { rules: { 'nested-interactive': { enabled: false } } });

	expect(results).toHaveNoViolations();
});

it('offers every policy', async () => {
	render(<AppLogStorageField policy='all' onChange={jest.fn()} />, { wrapper: withTranslations().build() });

	await userEvent.click(screen.getByRole('combobox', { name: 'Logs to store' }));

	expect(await screen.findAllByRole('option')).toHaveLength(3);
	expect(screen.getByRole('option', { name: 'All' })).toBeVisible();
	expect(screen.getByRole('option', { name: 'Errors only' })).toBeVisible();
	expect(screen.getByRole('option', { name: 'None' })).toBeVisible();
});

it("reports the admin's choice", async () => {
	const onChange = jest.fn();
	render(<AppLogStorageField policy='all' onChange={onChange} />, { wrapper: withTranslations().build() });

	await userEvent.click(screen.getByRole('combobox', { name: 'Logs to store' }));
	await userEvent.click(await screen.findByRole('option', { name: 'None' }));

	expect(onChange).toHaveBeenCalledWith('none');
});

it("stores the admin's choice and shows the policy the server now applies", async () => {
	const setLogStorage = jest.fn((_params: unknown) => ({ policy: 'none' as const }));

	render(<AppLogStorageFieldWithData appId='app-id' />, {
		wrapper: withTranslations()
			.withEndpoint('GET', '/apps/:id/log-storage', () => ({ policy: 'errors' as const }))
			.withEndpoint('POST', '/apps/:id/log-storage', setLogStorage)
			.build(),
	});

	const select = await screen.findByRole('combobox', { name: 'Logs to store' });
	expect(select).toHaveTextContent('Errors only');

	await userEvent.click(select);
	await userEvent.click(await screen.findByRole('option', { name: 'None' }));

	await waitFor(() => expect(screen.getByRole('combobox', { name: 'Logs to store' })).toHaveTextContent('None'));
	expect(setLogStorage).toHaveBeenCalledWith({ policy: 'none' });
});
