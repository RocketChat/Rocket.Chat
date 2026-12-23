import type { E2ERoomState } from '@rocket.chat/ddp-client/e2ee';
import type { E2EEContextValue, E2EERoom } from '@rocket.chat/ui-contexts';
import { E2EEContext } from '@rocket.chat/ui-contexts';
import type { ReactNode } from 'react';
import { createElement } from 'react';

export const fakeE2EEStore = <T>(state: T) => ({ get: () => state, subscribe: () => () => undefined });

export const fakeE2EERoom = (state: E2ERoomState): E2EERoom => ({
	state: fakeE2EEStore<E2ERoomState | undefined>(state),
	getKeyId: () => undefined,
	hasKey: () => state === 'READY',
	resetKey: async () => undefined,
	decryptContent: async () => ({}),
});

export const withE2EE = (overrides: Partial<E2EEContextValue>) => {
	const value: E2EEContextValue = {
		state: fakeE2EEStore('READY'),
		getRoom: async () => null,
		decryptMessage: async (message) => message,
		decryptFile: async (file) => file,
		resolve: () => undefined,
		changePassword: async () => undefined,
		...overrides,
	};

	return function wrapWithE2EE(children: ReactNode) {
		return createElement(E2EEContext.Provider, { value }, children);
	};
};
