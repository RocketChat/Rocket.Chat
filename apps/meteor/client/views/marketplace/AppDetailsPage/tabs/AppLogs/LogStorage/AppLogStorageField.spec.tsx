import { mockAppRoot } from '@rocket.chat/mock-providers';
import { ServerContext } from '@rocket.chat/ui-contexts';
import { composeStories } from '@storybook/react';
import { QueryClient, onlineManager } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import type { ReactNode } from 'react';
import { useContext, useMemo } from 'react';

import AppLogStorageField from './AppLogStorageField';
import * as stories from './AppLogStorageField.stories';
import AppLogStorageFieldWithData from './AppLogStorageFieldWithData';
import { marketplaceQueryKeys } from '../../../../../../lib/queryKeys';

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story]);

const withTranslations = () =>
	mockAppRoot().withTranslations('en', 'core', {
		App_log_storage: 'Logs to store',
		App_log_storage_load_error: 'Could not load the log storage setting',
		App_log_storage_policy_all: 'All',
		App_log_storage_policy_errors: 'Errors only',
		App_log_storage_policy_none: 'None',
		Retry: 'Retry',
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

it('lets the admin retry when the policy fails to load', async () => {
	const getLogStorage = jest
		.fn<Promise<{ policy: 'errors' }>, []>()
		.mockRejectedValueOnce(new Error('unavailable'))
		.mockResolvedValue({ policy: 'errors' });

	render(<AppLogStorageFieldWithData appId='app-id' />, {
		wrapper: withTranslations().withEndpoint('GET', '/apps/:id/log-storage', getLogStorage).build(),
	});

	expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the log storage setting');

	await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

	expect(await screen.findByRole('combobox', { name: 'Logs to store' })).toHaveTextContent('Errors only');
});

it('keeps the policy the admin just stored when an earlier read answers late', async () => {
	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	let answerLateRead: (logStorage: { policy: 'all' }) => void = () => undefined;
	const getLogStorage = jest
		.fn<Promise<{ policy: 'all' }>, []>()
		.mockResolvedValueOnce({ policy: 'all' })
		.mockReturnValueOnce(
			new Promise((resolve) => {
				answerLateRead = resolve;
			}),
		);

	render(<AppLogStorageFieldWithData appId='app-id' />, {
		wrapper: withTranslations()
			.withQueryClient(queryClient)
			.withEndpoint('GET', '/apps/:id/log-storage', getLogStorage)
			.withEndpoint('POST', '/apps/:id/log-storage', () => ({ policy: 'none' as const }))
			.build(),
	});

	const select = await screen.findByRole('combobox', { name: 'Logs to store' });
	void queryClient.invalidateQueries({ queryKey: marketplaceQueryKeys.appLogStorage('app-id') });
	await waitFor(() => expect(getLogStorage).toHaveBeenCalledTimes(2));

	await userEvent.click(select);
	await userEvent.click(await screen.findByRole('option', { name: 'None' }));
	await waitFor(() => expect(screen.getByRole('combobox', { name: 'Logs to store' })).toHaveTextContent('None'));

	await act(async () => answerLateRead({ policy: 'all' }));
	await waitFor(() => expect(queryClient.isFetching()).toBe(0));

	expect(screen.getByRole('combobox', { name: 'Logs to store' })).toHaveTextContent('None');
});

it('stores a pending save under the app it was made for after the admin opens another app', async () => {
	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	let answerSave: (logStorage: { policy: 'none' }) => void = () => undefined;
	const getLogStorage = jest
		.fn<Promise<{ policy: 'all' | 'errors' }>, []>()
		.mockResolvedValueOnce({ policy: 'all' })
		.mockResolvedValue({ policy: 'errors' });
	const wrapper = withTranslations()
		.withQueryClient(queryClient)
		.withEndpoint('GET', '/apps/:id/log-storage', getLogStorage)
		.withEndpoint(
			'POST',
			'/apps/:id/log-storage',
			() =>
				new Promise<{ policy: 'none' }>((resolve) => {
					answerSave = resolve;
				}),
		)
		.build();
	const { rerender } = render(<AppLogStorageFieldWithData appId='app-a' />, { wrapper });

	await userEvent.click(await screen.findByRole('combobox', { name: 'Logs to store' }));
	await userEvent.click(await screen.findByRole('option', { name: 'None' }));

	rerender(<AppLogStorageFieldWithData appId='app-b' />);
	await waitFor(() => expect(screen.getByRole('combobox', { name: 'Logs to store' })).toHaveTextContent('Errors only'));

	await act(async () => answerSave({ policy: 'none' }));

	expect(queryClient.getQueryData(marketplaceQueryKeys.appLogStorage('app-a'))).toEqual({ policy: 'none' });
	expect(screen.getByRole('combobox', { name: 'Logs to store' })).toHaveTextContent('Errors only');
});

it("leaves another app's field usable while a save is pending", async () => {
	const getLogStorage = jest
		.fn<Promise<{ policy: 'all' | 'errors' }>, []>()
		.mockResolvedValueOnce({ policy: 'all' })
		.mockResolvedValue({ policy: 'errors' });
	const wrapper = withTranslations()
		.withEndpoint('GET', '/apps/:id/log-storage', getLogStorage)
		.withEndpoint('POST', '/apps/:id/log-storage', () => new Promise<{ policy: 'none' }>(() => undefined))
		.build();
	const { rerender } = render(<AppLogStorageFieldWithData appId='app-a' />, { wrapper });

	await userEvent.click(await screen.findByRole('combobox', { name: 'Logs to store' }));
	await userEvent.click(await screen.findByRole('option', { name: 'None' }));

	rerender(<AppLogStorageFieldWithData appId='app-b' />);

	await waitFor(() => expect(screen.getByRole('combobox', { name: 'Logs to store' })).toHaveTextContent('Errors only'));
	expect(screen.getByRole('combobox', { name: 'Logs to store' })).toBeEnabled();
});

it("keeps an app's field locked while its save is pending, also after the admin leaves and comes back", async () => {
	const wrapper = withTranslations()
		.withEndpoint('GET', '/apps/:id/log-storage', () => ({ policy: 'all' as const }))
		.withEndpoint('POST', '/apps/:id/log-storage', () => new Promise<{ policy: 'none' }>(() => undefined))
		.build();
	const { rerender } = render(<AppLogStorageFieldWithData appId='app-a' />, { wrapper });

	await userEvent.click(await screen.findByRole('combobox', { name: 'Logs to store' }));
	await userEvent.click(await screen.findByRole('option', { name: 'None' }));

	rerender(<AppLogStorageFieldWithData appId='app-b' />);
	await waitFor(() => expect(screen.getByRole('combobox', { name: 'Logs to store' })).toBeEnabled());

	rerender(<AppLogStorageFieldWithData appId='app-a' />);

	expect(await screen.findByRole('combobox', { name: 'Logs to store' })).toBeDisabled();
});

it('sends a save that was held back to the app it was made for after the admin opens another app', async () => {
	const savedTo: string[] = [];
	const RecordSaves = ({ children }: { children: ReactNode }) => {
		const server = useContext(ServerContext);
		const recording = useMemo(
			(): typeof server => ({
				...server,
				callEndpoint: (args) => {
					if (args.method === 'POST') {
						savedTo.push((args.keys as { id: string }).id);
					}
					return server.callEndpoint(args);
				},
			}),
			[server],
		);

		return <ServerContext.Provider value={recording}>{children}</ServerContext.Provider>;
	};
	const AppRoot = withTranslations()
		.withEndpoint('GET', '/apps/:id/log-storage', () => ({ policy: 'all' as const }))
		.withEndpoint('POST', '/apps/:id/log-storage', () => ({ policy: 'none' as const }))
		.build();
	const { rerender } = render(<AppLogStorageFieldWithData appId='app-a' />, {
		wrapper: ({ children }) => (
			<AppRoot>
				<RecordSaves>{children}</RecordSaves>
			</AppRoot>
		),
	});
	const select = await screen.findByRole('combobox', { name: 'Logs to store' });

	try {
		onlineManager.setOnline(false);
		await userEvent.click(select);
		await userEvent.click(await screen.findByRole('option', { name: 'None' }));
		rerender(<AppLogStorageFieldWithData appId='app-b' />);
	} finally {
		act(() => onlineManager.setOnline(true));
	}

	await waitFor(() => expect(savedTo).toEqual(['app-a']));
});
