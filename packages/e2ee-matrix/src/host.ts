import type { RestClientInterface } from '@rocket.chat/api-client';
import type { IRoom } from '@rocket.chat/core-typings';

import type { MatrixMessage } from './MatrixFailures.js';
import type { MatrixSealed, MatrixSubmission } from './MatrixOutbox.js';

/** What the application hosting the engine provides for a session. */
export type MatrixHost = {
	rest: Pick<RestClientInterface, 'get' | 'post' | 'send' | 'getCredentials'>;
	messages: {
		get: (id: string) => MatrixMessage | undefined;
		all: () => Iterable<MatrixMessage>;
		store: (message: MatrixMessage) => void;
		update: (matches: (message: MatrixMessage) => boolean, change: (message: MatrixMessage) => MatrixMessage) => void;
	};
	/** Messages of open threads, which may not be in the room timeline. */
	threads: { update: (change: (message: MatrixMessage) => MatrixMessage) => void };
	rooms: { get: (rid: string) => IRoom | undefined };
	outbox: {
		has: (id: string) => boolean;
		clear: () => void;
		restore: (submission: MatrixSubmission, sealed: MatrixSealed, failure: (error: unknown) => string) => void;
	};
	onMessageReceived: (transform: (message: MatrixMessage) => Promise<MatrixMessage>) => () => void;
	/** The largest upload in bytes, or -1 for no limit. */
	getMediaLimit: () => number;
	/** The text shown in place of a verification event. */
	getVerificationText: () => string;
};

let connected: MatrixHost | undefined;

export const connectMatrixHost = (host: MatrixHost): void => {
	connected = host;
};

export const getMatrixHost = (): MatrixHost => {
	if (!connected) throw new Error('Matrix host is not connected');
	return connected;
};
