import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, renderHook, waitFor } from '@testing-library/react';

import { useAllGroupsSettings } from './useAllGroupsSettings';
import { useUpsertGroupEntry } from './useUpsertGroupEntry';

const appRoot = (dispatchToastMessage: jest.Mock, endpoint: () => unknown) =>
	mockAppRoot()
		.withJohnDoe()
		.withUserPreference('sidebarCategories', [{ _id: 'Channels', name: 'Channels', default: true }])
		.withEndpoint('POST', '/v1/users.setPreferences', endpoint as any)
		.withToastMessageDispatch(dispatchToastMessage)
		.build();

const rejection = new Error('error-invalid-param');
const reject = () => {
	throw rejection;
};

describe('a rejected sidebar categories write', () => {
	it('is reported once when a single group is changed', async () => {
		const dispatchToastMessage = jest.fn();
		const { result } = renderHook(() => useUpsertGroupEntry(), { wrapper: appRoot(dispatchToastMessage, reject) });

		act(() => result.current('Channels', { activityFilterHours: 24 }));

		await waitFor(() => expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: rejection }));
		expect(dispatchToastMessage).toHaveBeenCalledTimes(1);
	});

	it('is reported once when every group is changed', async () => {
		const dispatchToastMessage = jest.fn();
		const { result } = renderHook(() => useAllGroupsSettings(), { wrapper: appRoot(dispatchToastMessage, reject) });

		act(() => result.current.setActivityFilterHours(24));

		await waitFor(() => expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: rejection }));
		expect(dispatchToastMessage).toHaveBeenCalledTimes(1);
	});

	it('is reported even when a later write supersedes it', async () => {
		const dispatchToastMessage = jest.fn();
		const endpoint = jest
			.fn()
			.mockImplementationOnce(reject)
			.mockImplementationOnce(() => ({ user: {} }));
		const { result } = renderHook(() => useUpsertGroupEntry(), { wrapper: appRoot(dispatchToastMessage, endpoint) });

		act(() => {
			result.current('Channels', { activityFilterHours: 24 });
			result.current('Channels', { showUnreads: true });
		});

		await waitFor(() => expect(endpoint).toHaveBeenCalledTimes(2));
		await waitFor(() => expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: rejection }));
		expect(dispatchToastMessage).toHaveBeenCalledTimes(1);
	});

	it('stays quiet when the write goes through', async () => {
		const dispatchToastMessage = jest.fn();
		const endpoint = jest.fn(() => ({ user: {} }));
		const { result } = renderHook(() => useUpsertGroupEntry(), { wrapper: appRoot(dispatchToastMessage, endpoint) });

		act(() => result.current('Channels', { activityFilterHours: 24 }));

		await waitFor(() => expect(endpoint).toHaveBeenCalled());
		expect(dispatchToastMessage).not.toHaveBeenCalled();
	});
});
