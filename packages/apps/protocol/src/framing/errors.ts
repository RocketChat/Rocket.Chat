import type { Defined } from './jsonrpc';

/**
 * The closed set of error codes that cross the host/subprocess boundary. A call site
 * names one of these; it never writes a bare number.
 */
export const ErrorCode = {
	PARSE_ERROR: -32700,
	INVALID_REQUEST: -32600,
	METHOD_NOT_FOUND: -32601,
	INVALID_PARAMS: -32602,
	INTERNAL_ERROR: -32603,
	/** A handler or a bridge threw. */
	SERVER_ERROR: -32000,
	/** An app threw an `AppsEngineException`; equals `AppsEngineException.JSONRPC_ERROR_CODE`. */
	APPS_ENGINE_EXCEPTION: -32070,
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

/** The log entries that the subprocess collected for the call that failed. */
type WithLogs = { logs?: object };

/** The standard codes carry the context of the failure, if any, in `detail`. */
type StandardErrorData = WithLogs & { detail?: Defined };

/** What `error.data` holds for each code. A raw `Error` is never a member. */
export type ErrorDataByCode = {
	[ErrorCode.PARSE_ERROR]: StandardErrorData;
	[ErrorCode.INVALID_REQUEST]: StandardErrorData;
	[ErrorCode.METHOD_NOT_FOUND]: StandardErrorData;
	[ErrorCode.INVALID_PARAMS]: StandardErrorData;
	[ErrorCode.INTERNAL_ERROR]: StandardErrorData;
	[ErrorCode.SERVER_ERROR]: WithLogs & { name?: string; stack?: string };
	[ErrorCode.APPS_ENGINE_EXCEPTION]: WithLogs & { name: string };
};

export type ErrorData<C extends ErrorCode> = ErrorDataByCode[C];

/**
 * Keeps the identity of a thrown `Error` in the shape of `SERVER_ERROR`, in place of the `Error` itself.
 * A thrown value that is not an `Error` has no identity to keep, so its data is empty.
 */
export const toServerErrorData = (thrown: unknown): ErrorData<typeof ErrorCode.SERVER_ERROR> => {
	if (!(thrown instanceof Error)) {
		return {};
	}

	const { name, stack } = thrown;

	return { name, stack };
};

/**
 * The message of a `SERVER_ERROR` for any thrown value. It never throws, whatever the value is.
 * An object that is not an `Error` but carries a text `message` keeps that message.
 */
export const toServerErrorMessage = (thrown: unknown): string => {
	try {
		if (typeof thrown === 'object' && thrown !== null && 'message' in thrown && typeof thrown.message === 'string') {
			return thrown.message;
		}

		return thrown instanceof Error ? String(thrown.message) : String(thrown);
	} catch {
		// A value like an object without a prototype cannot be turned into text by `String`.
		try {
			return Object.prototype.toString.call(thrown);
		} catch {
			return 'Unknown error';
		}
	}
};
