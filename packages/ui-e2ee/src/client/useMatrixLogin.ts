import { useSyncExternalStore } from 'react';

import { useMatrixClient } from './MatrixClientContext.js';

/** The Matrix device and login token of this browser, kept current when another tab changes them. */
export const useMatrixLogin = () => {
	const { login } = useMatrixClient();
	const device = useSyncExternalStore(login.subscribe, login.getDevice, () => null);
	const token = useSyncExternalStore(login.subscribe, login.getToken, () => null);
	return { device, token };
};
