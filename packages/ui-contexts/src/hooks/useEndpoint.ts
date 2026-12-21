import { RestClientError } from '@rocket.chat/api-client';
import type { Serialized } from '@rocket.chat/core-typings';
import type { Method, OperationParams, OperationResult, PathPattern, UrlParams } from '@rocket.chat/rest-typings';
import { useCallback, useContext, useRef } from 'react';

import { ServerContext } from '../ServerContext';

type EndpointOptions = {
	signal?: AbortSignal;
	/**
	 * Keeps the request alive past the document being torn down, for the one thing that has to be said on the way
	 * out: a fetch started from a `pagehide` handler is otherwise cancelled along with the page.
	 *
	 * The REST client already takes it — its options are `Omit<RequestInit, 'method'>` — so the only thing missing
	 * was a way to ask for it from here.
	 */
	keepalive?: boolean;
	/**
	 * Rejects a failed request with the `RestClientError`, which carries the response next to its body.
	 *
	 * Without it the rejection is the body alone, as callers written before the error existed expect.
	 */
	throwRestClientError?: boolean;
};

const rejectWithErrorBody = (error: unknown): never => {
	throw error instanceof RestClientError ? error.body : error;
};

export type EndpointFunction<TMethod extends Method, TPathPattern extends PathPattern> =
	undefined extends OperationParams<TMethod, TPathPattern>
		? (
				params?: OperationParams<TMethod, TPathPattern>,
				options?: EndpointOptions,
			) => Promise<Serialized<OperationResult<TMethod, TPathPattern>>>
		: (
				params: OperationParams<TMethod, TPathPattern>,
				options?: EndpointOptions,
			) => Promise<Serialized<OperationResult<TMethod, TPathPattern>>>;

export function useEndpoint<TMethod extends Method, TPathPattern extends PathPattern>(
	method: TMethod,
	pathPattern: TPathPattern,
	...[keys]: NoInfer<undefined extends UrlParams<TPathPattern> ? [keys?: UrlParams<TPathPattern>] : [keys: UrlParams<TPathPattern>]>
): EndpointFunction<TMethod, TPathPattern> {
	const { callEndpoint } = useContext(ServerContext);
	const keysRef = useRef(keys);
	keysRef.current = keys;

	return useCallback(
		(params: OperationParams<TMethod, TPathPattern> | undefined, options?: EndpointOptions) => {
			const request = callEndpoint({
				method,
				pathPattern,
				keys: keysRef.current as UrlParams<TPathPattern>,
				params: params as OperationParams<TMethod, TPathPattern>,
				signal: options?.signal,
				keepalive: options?.keepalive,
			});

			return options?.throwRestClientError ? request : request.catch(rejectWithErrorBody);
		},
		[callEndpoint, pathPattern, method],
	);
}
