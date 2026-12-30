import type { MatrixClient } from '../client/MatrixClientContext.js';

/** A login held in memory, in place of the application's storage. */
export const createFakeLogin = (device: string | null = null, token: string | null = 'login') => {
	const listeners = new Set<() => void>();
	const current = { device, token };
	const login: MatrixClient['login'] = {
		getDevice: () => current.device,
		getToken: () => current.token,
		subscribe: (listener) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
	};
	const setLogin = (change: Partial<typeof current>) => {
		Object.assign(current, change);
		listeners.forEach((listener) => listener());
	};
	return { login, setLogin };
};
