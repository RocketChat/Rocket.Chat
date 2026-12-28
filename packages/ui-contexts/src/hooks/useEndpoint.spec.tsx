import { RestClientError } from '@rocket.chat/api-client';
import { renderHook } from '@testing-library/react';
import type { ContextType, ReactNode } from 'react';

import { ServerContext } from '../ServerContext';
import { useEndpoint } from './useEndpoint';

const body = { success: false, error: 'error-not-allowed' };
// jsdom has no fetch Response; the hook reads nothing from it.
const failure = new RestClientError({ status: 403 } as Response, body);

const endpointRejectingWith = (error: unknown) =>
	renderHook(() => useEndpoint('GET', '/v1/me'), {
		wrapper: ({ children }: { children: ReactNode }) => (
			<ServerContext.Provider value={{ callEndpoint: () => Promise.reject(error) } as unknown as ContextType<typeof ServerContext>}>
				{children}
			</ServerContext.Provider>
		),
	}).result.current;

describe('useEndpoint', () => {
	it('rejects a failed request with its body', async () => {
		const getMe = endpointRejectingWith(failure);

		await expect(getMe()).rejects.toBe(body);
	});

	it('rejects with the error that carries the response when asked to', async () => {
		const getMe = endpointRejectingWith(failure);

		await expect(getMe(undefined, { throwRestClientError: true })).rejects.toBe(failure);
	});

	it('rejects with any other failure as it is', async () => {
		const networkFailure = new TypeError('Failed to fetch');
		const getMe = endpointRejectingWith(networkFailure);

		await expect(getMe()).rejects.toBe(networkFailure);
	});
});
