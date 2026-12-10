import type { Serialized } from '@rocket.chat/core-typings';
import type {
	ServerMethodName,
	ServerMethodParameters,
	ServerMethodReturn,
	StreamerCallbackArgs,
	StreamerEvents,
	StreamNames,
	StreamKeys,
} from '@rocket.chat/ddp-client';
import type { Method, PathFor, OperationParams, OperationResult, UrlParams, PathPattern } from '@rocket.chat/rest-typings';
import type { ServerContextValue, UploadResult } from '@rocket.chat/ui-contexts';
import { AvatarUrlContext, ServerContext } from '@rocket.chat/ui-contexts';
import { compile } from 'path-to-regexp';
import type { ReactNode } from 'react';
import { useMemo } from 'react';

import type { ChatSDK } from './sdk';

function createServerContextValue(sdk: ChatSDK, serverUrl: string): ServerContextValue {
	const callMethod = <MethodName extends ServerMethodName>(
		methodName: MethodName,
		...args: ServerMethodParameters<MethodName>
	): Promise<ServerMethodReturn<MethodName>> => sdk.call(methodName, ...(args as any)) as Promise<ServerMethodReturn<MethodName>>;

	const callEndpoint = <TMethod extends Method, TPathPattern extends PathPattern>({
		method,
		pathPattern,
		keys,
		params,
		signal,
		keepalive,
	}: {
		method: TMethod;
		pathPattern: TPathPattern;
		keys: UrlParams<TPathPattern>;
		params: OperationParams<TMethod, TPathPattern>;
		signal?: AbortSignal;
		keepalive?: boolean;
	}): Promise<Serialized<OperationResult<TMethod, TPathPattern>>> => {
		const compiledPath = compile(pathPattern, { encode: encodeURIComponent })(keys) as any;

		switch (method) {
			case 'GET':
				return sdk.rest.get(compiledPath, params as any, { signal, keepalive }) as any;
			case 'POST':
				return sdk.rest.post(compiledPath, params as any, { signal, keepalive }) as any;
			case 'PUT':
				return sdk.rest.put(compiledPath, params as never, { signal, keepalive }) as never;
			case 'DELETE':
				return sdk.rest.delete(compiledPath, params as any, { signal, keepalive }) as any;
			default:
				throw new Error('Invalid HTTP method');
		}
	};

	const uploadToEndpoint = (endpoint: PathFor<'POST'>, formData: any): Promise<UploadResult> =>
		sdk.rest.post(endpoint as any, formData);

	const getStream =
		<N extends StreamNames>(streamName: N) =>
		<K extends StreamKeys<N>>(eventName: K, callback: (...args: StreamerCallbackArgs<N, K>) => void): (() => void) =>
			sdk.stream(streamName, [eventName], callback).stop;

	// ponytail: no onAnyStreamEvent on DDPSDK; unused by expo-lab screens
	const getStreamAll =
		<N extends StreamNames>(_streamName: N) =>
		(_callback: (eventName: string, args: StreamerEvents[N][number]['args']) => void): (() => void) =>
			() => undefined;

	const writeStream = <N extends StreamNames, K extends StreamKeys<N>>(
		streamName: N,
		streamKey: K,
		...args: StreamerCallbackArgs<N, K>
	) => sdk.publish(streamName, streamKey as string, ...args);

	return {
		absoluteUrl: (path) => `${serverUrl}${path.startsWith('/') ? '' : '/'}${path}`,
		callMethod,
		callEndpoint,
		uploadToEndpoint,
		getStream,
		getStreamAll,
		writeStream,
	};
}

function createAvatarUrlValue(serverUrl: string) {
	const getUserPathAvatar = (usernameOrParams: string | { userId?: string; username?: string; etag?: string | null }, etag?: string | null) => {
		const username = typeof usernameOrParams === 'string' ? usernameOrParams : usernameOrParams.username;
		const userId = typeof usernameOrParams === 'object' ? usernameOrParams.userId : undefined;
		const tag = typeof usernameOrParams === 'object' ? usernameOrParams.etag : etag;
		if (userId) return `${serverUrl}/avatar/${encodeURIComponent(userId)}${tag ? `?etag=${tag}` : ''}`;
		return `${serverUrl}/avatar/${encodeURIComponent(username ?? '')}${tag ? `?etag=${tag}` : ''}`;
	};
	return {
		getUserPathAvatar: getUserPathAvatar as any,
		getRoomPathAvatar: (({ rid, etag }: { rid?: string; etag?: string | null }) =>
			`${serverUrl}/avatar/room/${rid ?? ''}${etag ? `?etag=${etag}` : ''}`) as any,
		getContactPathAvatar: ({ contactId, etag }: { contactId: string; etag?: string | null }) =>
			`${serverUrl}/avatar/${encodeURIComponent(contactId)}${etag ? `?etag=${etag}` : ''}`,
	};
}

export function ServerProvider({ sdk, serverUrl, children }: { sdk: ChatSDK; serverUrl: string; children: ReactNode }) {
	const serverValue = useMemo(() => createServerContextValue(sdk, serverUrl), [sdk, serverUrl]);
	const avatarValue = useMemo(() => createAvatarUrlValue(serverUrl), [serverUrl]);
	return (
		<ServerContext.Provider value={serverValue}>
			<AvatarUrlContext.Provider value={avatarValue}>
				{children}
			</AvatarUrlContext.Provider>
		</ServerContext.Provider>
	);
}
