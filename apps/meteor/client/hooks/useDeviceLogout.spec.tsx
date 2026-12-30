import { mockAppRoot } from '@rocket.chat/mock-providers';
import { QueryClient } from '@tanstack/react-query';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { withMatrixClient } from '../lib/e2ee/tests/withMatrixClient';
import { removeStoredItem, STORAGE_KEYS } from '../lib/sdk/storage';
import { useDeviceLogout } from './useDeviceLogout';

const SESSION_ID = 'session-id';

type Endpoint = '/v1/sessions/logout' | '/v1/sessions/logout.me';

const setup = ({
	isCurrentSession,
	connectionId,
	endpoint,
	shouldFail = false,
	openContextualBar = false,
}: {
	isCurrentSession?: boolean;
	connectionId?: string;
	endpoint: Endpoint;
	shouldFail?: boolean;
	openContextualBar?: boolean;
}) => {
	const dispatchToastMessage = jest.fn();
	const logout = jest.fn(() => Promise.resolve());
	const navigate = jest.fn();
	const logoutEndpoint = jest.fn(() => {
		if (shouldFail) {
			throw new Error('logout failed');
		}
		return { sessionId: SESSION_ID };
	});

	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	});
	const invalidateQueries = jest.spyOn(queryClient, 'invalidateQueries');

	let builder = mockAppRoot()
		.wrap(withMatrixClient)
		.withQueryClient(queryClient)
		.withConnectionStatus({ sessionId: connectionId })
		.withEndpoint('POST', endpoint, logoutEndpoint)
		.withRouter({ navigate })
		.withToastMessageDispatch(dispatchToastMessage)
		.withLogout(logout);

	// `isContextualBarOpen` is derived from the `id` route param matching the session id.
	if (openContextualBar) {
		builder = builder.withRouteParameter('id', SESSION_ID);
	}

	const { result } = renderHook(() => useDeviceLogout(SESSION_ID, endpoint, isCurrentSession), { wrapper: builder.build() });

	return { result, dispatchToastMessage, logout, navigate, logoutEndpoint, invalidateQueries };
};

const openModalAndConfirm = async (openLogoutModal: () => void) => {
	act(() => {
		openLogoutModal();
	});

	const confirmButton = screen.getByRole('button', { name: 'Logout_Device' });
	await userEvent.click(confirmButton);
};

describe('useDeviceLogout', () => {
	it('should open a confirmation modal when the returned callback is invoked', () => {
		const { result } = setup({ endpoint: '/v1/sessions/logout' });

		expect(screen.queryByRole('button', { name: 'Logout_Device' })).not.toBeInTheDocument();

		act(() => {
			result.current();
		});

		expect(screen.getByRole('button', { name: 'Logout_Device' })).toBeInTheDocument();
	});

	describe('for another session', () => {
		it('should log the device out, show a success toast and close the modal on success', async () => {
			const { result, dispatchToastMessage, logout, invalidateQueries } = setup({ endpoint: '/v1/sessions/logout' });

			await openModalAndConfirm(result.current);

			await waitFor(() => {
				expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'success', message: 'Device_Logged_Out' });
			});
			expect(invalidateQueries).toHaveBeenCalled();
			expect(logout).not.toHaveBeenCalled();

			await waitFor(() => {
				expect(screen.queryByRole('button', { name: 'Logout_Device' })).not.toBeInTheDocument();
			});
		});

		it('should call the endpoint with the session id', async () => {
			const { result, logoutEndpoint } = setup({ endpoint: '/v1/sessions/logout' });

			await openModalAndConfirm(result.current);

			await waitFor(() => {
				expect(logoutEndpoint).toHaveBeenCalledWith({ sessionId: SESSION_ID });
			});
		});

		it('should close the contextual bar when it is open for the logged out session', async () => {
			const { result, navigate } = setup({ endpoint: '/v1/sessions/logout', openContextualBar: true });

			await openModalAndConfirm(result.current);

			await waitFor(() => {
				expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ name: 'device-management', params: {} }), expect.anything());
			});
		});

		it('should show an error toast and close the modal on failure, without a success toast', async () => {
			const { result, dispatchToastMessage, logout, invalidateQueries } = setup({
				endpoint: '/v1/sessions/logout',
				shouldFail: true,
			});

			await openModalAndConfirm(result.current);

			await waitFor(() => {
				expect(dispatchToastMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
			});
			expect(dispatchToastMessage).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'success' }));
			expect(invalidateQueries).not.toHaveBeenCalled();
			expect(logout).not.toHaveBeenCalled();

			await waitFor(() => {
				expect(screen.queryByRole('button', { name: 'Logout_Device' })).not.toBeInTheDocument();
			});
		});
	});

	it('does not delay a native-only user on a workspace that auto-enrolled a Matrix device', async () => {
		const device = JSON.stringify(['@john:rc.test', 'UNUSED']);
		localStorage.setItem('rc-matrix:last-device', device);
		try {
			const { result, logout } = setup({ endpoint: '/v1/sessions/logout.me', isCurrentSession: true });
			await openModalAndConfirm(result.current);
			await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
			expect(screen.queryByTestId('matrix-logout')).not.toBeInTheDocument();
		} finally {
			localStorage.removeItem('rc-matrix:last-device');
		}
	});

	it('does not gate a different session when the current device has used Matrix', async () => {
		const device = JSON.stringify(['@john:rc.test', 'CURRENT']);
		localStorage.setItem('rc-matrix:last-device', device);
		localStorage.setItem(`rc-matrix:${device}:used`, '1');
		try {
			const { result, logout, logoutEndpoint } = setup({ endpoint: '/v1/sessions/logout.me', isCurrentSession: false });
			await openModalAndConfirm(result.current);
			await waitFor(() => expect(logoutEndpoint).toHaveBeenCalledTimes(1));
			expect(logout).not.toHaveBeenCalled();
			expect(screen.queryByTestId('matrix-logout')).not.toBeInTheDocument();
		} finally {
			localStorage.removeItem(`rc-matrix:${device}:used`);
			localStorage.removeItem('rc-matrix:last-device');
		}
	});

	describe('for the current session', () => {
		it('protects the current connection in the admin table but closes without acting when the login is revoked', async () => {
			const device = JSON.stringify(['@john:rc.test', 'CURRENT']);
			localStorage.setItem('rc-matrix:last-device', device);
			localStorage.setItem(`rc-matrix:${device}:used`, '1');
			try {
				const { result, logout, logoutEndpoint } = setup({ endpoint: '/v1/sessions/logout', connectionId: SESSION_ID });
				await openModalAndConfirm(result.current);
				expect(screen.getByTestId('matrix-logout')).toBeVisible();
				act(() => removeStoredItem(STORAGE_KEYS.MATRIX_DEVICE));
				expect(screen.queryByTestId('matrix-logout')).not.toBeInTheDocument();
				expect(logoutEndpoint).not.toHaveBeenCalled();
				expect(logout).not.toHaveBeenCalled();
			} finally {
				localStorage.removeItem(`rc-matrix:${device}:used`);
				localStorage.removeItem('rc-matrix:last-device');
			}
		});

		it('keeps a Matrix login and its keys until the user explicitly accepts the offline risk', async () => {
			const device = JSON.stringify(['@john:rc.test', 'CURRENT']);
			const online = jest.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
			localStorage.setItem('rc-matrix:last-device', device);
			localStorage.setItem(`rc-matrix:${device}:used`, '1');
			try {
				const { result, logout, logoutEndpoint } = setup({ endpoint: '/v1/sessions/logout.me', isCurrentSession: true });
				await openModalAndConfirm(result.current);
				expect(logoutEndpoint).not.toHaveBeenCalled();
				expect(screen.getByTestId('matrix-logout-status')).toHaveAttribute('data-status', 'offline');
				expect(screen.getByText('Federation_Matrix_Logout_offline')).toBeVisible();
				expect(screen.queryByTestId('matrix-logout-confirm')).not.toBeInTheDocument();
				expect(screen.queryByTestId('matrix-logout-check')).not.toBeInTheDocument();
				expect(screen.queryByText('Federation_Matrix_Backup_stale')).not.toBeInTheDocument();
				await userEvent.click(screen.getByTestId('matrix-logout-cancel'));
				expect(logout).not.toHaveBeenCalled();
				expect(screen.queryByTestId('matrix-logout')).not.toBeInTheDocument();

				await openModalAndConfirm(result.current);
				expect(screen.getByTestId('matrix-logout-warning')).toBeVisible();
				await userEvent.click(screen.getByTestId('matrix-logout-anyway'));
				await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
				expect(logoutEndpoint).toHaveBeenCalledTimes(1);
			} finally {
				online.mockRestore();
				localStorage.removeItem(`rc-matrix:${device}:used`);
				localStorage.removeItem('rc-matrix:last-device');
			}
		});

		it('should log the user out and close the modal on success, without any toast', async () => {
			const { result, dispatchToastMessage, logout } = setup({
				endpoint: '/v1/sessions/logout.me',
				isCurrentSession: true,
			});

			await openModalAndConfirm(result.current);

			await waitFor(() => {
				expect(logout).toHaveBeenCalledTimes(1);
			});
			expect(dispatchToastMessage).not.toHaveBeenCalled();

			await waitFor(() => {
				expect(screen.queryByRole('button', { name: 'Logout_Device' })).not.toBeInTheDocument();
			});
		});

		it('should still log the user out and close the modal on failure, without any toast', async () => {
			const { result, dispatchToastMessage, logout } = setup({
				endpoint: '/v1/sessions/logout.me',
				isCurrentSession: true,
				shouldFail: true,
			});

			await openModalAndConfirm(result.current);

			await waitFor(() => {
				expect(logout).toHaveBeenCalledTimes(1);
			});
			expect(dispatchToastMessage).not.toHaveBeenCalled();

			await waitFor(() => {
				expect(screen.queryByRole('button', { name: 'Logout_Device' })).not.toBeInTheDocument();
			});
		});
	});
});
