import type { E2EEContextValue } from '@rocket.chat/ui-contexts';
import { E2EEContext } from '@rocket.chat/ui-contexts';
import type { ReactNode } from 'react';
import { createElement } from 'react';

/** Wraps an app root with an encryption that only does what the test gives it. */
export const withE2EE = (overrides: Partial<E2EEContextValue>) => {
	const value: E2EEContextValue = {
		state: { get: () => 'READY', subscribe: () => () => undefined },
		getRoom: async () => null,
		decryptMessage: async (message) => message,
		decryptFile: async (file) => file,
		enterPassword: () => undefined,
		savePassword: () => undefined,
		changePassword: async () => undefined,
		...overrides,
	};

	return function wrapWithE2EE(children: ReactNode) {
		return createElement(E2EEContext.Provider, { value }, children);
	};
};
