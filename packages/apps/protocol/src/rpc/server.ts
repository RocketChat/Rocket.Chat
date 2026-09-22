import type { z } from 'zod';

import { ErrorCode, toServerErrorData, toServerErrorMessage } from '../framing/errors';
import type { Defined, ErrorObject, NotificationObject, RequestObject, SuccessObject } from '../framing/jsonrpc';
import { JsonRpcError, error, success } from '../framing/jsonrpc';
import type { Contract, Domain, InputOf, OutputOf, Procedure } from './contract';

type MaybePromise<T> = T | Promise<T>;

export type HandlerOptions<P extends Procedure, Ctx> = {
	ctx: Ctx;
	input: InputOf<P>;
	path: string;
	procedure: P;
};

export type Handler<P extends Procedure, Ctx> = (options: HandlerOptions<P, Ctx>) => MaybePromise<OutputOf<P>>;

/** One handler for each procedure of a domain. */
export type Handlers<D extends Domain, Ctx> = { [N in keyof D]: Handler<D[N], Ctx> };

/** One `Handlers` object for each domain of a contract. */
export type ContractHandlers<C extends Contract, Ctx> = { [D in keyof C]: Handlers<C[D], Ctx> };

/**
 * Wraps a handler. It gets the input after validation, and it can return without a call to
 * `next`, which skips the handler.
 */
export type Middleware<Ctx> = (options: {
	ctx: Ctx;
	path: string;
	procedure: Procedure;
	input: unknown;
	next: () => Promise<unknown>;
}) => MaybePromise<unknown>;

type AnyHandler = (options: never) => unknown;

type ErasedHandler = (options: HandlerOptions<Procedure, unknown>) => unknown;

export class UnknownProcedureError extends Error {
	constructor(public readonly path: string) {
		super(`Unknown procedure ${path}`);
		this.name = 'UnknownProcedureError';
	}
}

export class InputError extends Error {
	constructor(
		public readonly path: string,
		public readonly issues: z.core.$ZodIssue[],
	) {
		super(`Invalid input for ${path}`);
		this.name = 'InputError';
	}
}

/** A request sent to a notification procedure, or the reverse. */
export class KindMismatchError extends Error {
	constructor(public readonly path: string) {
		super(`Wrong message kind for ${path}`);
		this.name = 'KindMismatchError';
	}
}

const wrap =
	<Ctx>(middleware: Middleware<Ctx>, handler: AnyHandler): ErasedHandler =>
	(options) =>
		middleware({
			ctx: options.ctx as Ctx,
			path: options.path,
			procedure: options.procedure,
			input: options.input,
			next: async () => handler(options as never),
		});

/** Apply a middleware to one procedure. */
export function use<Ctx, H extends AnyHandler>(middleware: Middleware<Ctx>, handler: H): H;
export function use<Ctx>(middleware: Middleware<Ctx>, handler: AnyHandler): AnyHandler {
	return wrap(middleware, handler);
}

export type Implementation<C extends Contract, Ctx> = {
	readonly contract: C;

	/** Run one procedure: validation, middleware, then the handler. Throws on every failure. */
	call(path: string, params: unknown, ctx: Ctx): Promise<unknown>;

	/**
	 * Answer one inbound message. A request always gets a response. A notification gets none, and
	 * its failure rejects.
	 */
	dispatch(message: RequestObject | NotificationObject, ctx: Ctx): Promise<SuccessObject | ErrorObject | undefined>;
};

type Entry = {
	procedure: Procedure;
	run: (ctx: unknown, input: unknown) => Promise<unknown>;
};

/**
 * Names each field that failed, so the app author can fix the call without the Zod internals on
 * the wire. An unknown key is named by the key, not by the empty path of its parent.
 */
const toInvalidParamsDetail = (issues: z.core.$ZodIssue[]): string[] =>
	issues.flatMap((issue) => {
		if (issue.code === 'unrecognized_keys') {
			return issue.keys.map((key) => `${[...issue.path, key].join('.')}: Unrecognized key`);
		}

		return [`${issue.path.join('.') || 'params'}: ${issue.message}`];
	});

/** Read a property of any thrown value without ever throwing, whatever the value is. */
const read = (thrown: unknown, property: 'code' | 'name'): unknown => {
	try {
		return typeof thrown === 'object' || typeof thrown === 'function' ? (thrown as Record<string, unknown> | null)?.[property] : undefined;
	} catch {
		return undefined;
	}
};

/** The name that an Apps-Engine exception shows to the host when it carries none. */
const DEFAULT_EXCEPTION_NAME = 'AppsEngineException';

const toJsonRpcError = (thrown: unknown): JsonRpcError => {
	if (thrown instanceof UnknownProcedureError) {
		return JsonRpcError.methodNotFound(thrown.path);
	}

	if (thrown instanceof KindMismatchError) {
		return JsonRpcError.invalidRequest();
	}

	if (thrown instanceof InputError) {
		return JsonRpcError.invalidParams(toInvalidParamsDetail(thrown.issues));
	}

	if (read(thrown, 'code') === ErrorCode.APPS_ENGINE_EXCEPTION) {
		const name = read(thrown, 'name');

		return new JsonRpcError(toServerErrorMessage(thrown), ErrorCode.APPS_ENGINE_EXCEPTION, {
			name: typeof name === 'string' ? name : DEFAULT_EXCEPTION_NAME,
		});
	}

	return new JsonRpcError(toServerErrorMessage(thrown), ErrorCode.SERVER_ERROR, toServerErrorData(thrown));
};

/**
 * Bind one handler to each procedure of a contract. The contract is the surface: a handler that it
 * does not declare is unreachable.
 */
export function implement<C extends Contract, Ctx>(
	contract: C,
	handlers: ContractHandlers<C, Ctx>,
	options: { use?: Middleware<Ctx>[] } = {},
): Implementation<C, Ctx> {
	const registry = new Map<string, Entry>();

	for (const [domainName, domain] of Object.entries(contract)) {
		for (const [procedureName, procedure] of Object.entries(domain)) {
			if (domainName.includes('.') || procedureName.includes('.')) {
				throw new TypeError(`A contract key must not contain a dot: ${domainName}.${procedureName}`);
			}

			const path = `${domainName}.${procedureName}`;
			const handler = (handlers as Record<string, Record<string, AnyHandler> | undefined>)[domainName]?.[procedureName];

			if (typeof handler !== 'function') {
				throw new TypeError(`No handler for ${path}`);
			}

			const run = (options.use ?? []).reduceRight<AnyHandler>((next, middleware) => wrap(middleware, next), handler);

			registry.set(path, {
				procedure,
				run: async (ctx, input) => run({ ctx, input, path, procedure } as never),
			});
		}
	}

	const call = async (path: string, params: unknown, ctx: Ctx): Promise<unknown> => {
		const entry = registry.get(path);

		if (!entry) {
			throw new UnknownProcedureError(path);
		}

		const parsed = entry.procedure.input.safeParse(params);

		if (!parsed.success) {
			throw new InputError(path, parsed.error.issues);
		}

		return entry.run(ctx, parsed.data);
	};

	const dispatch = async (message: RequestObject | NotificationObject, ctx: Ctx): Promise<SuccessObject | ErrorObject | undefined> => {
		const kind = 'id' in message ? 'request' : 'notification';
		const entry = registry.get(message.method);

		const outcome =
			entry && entry.procedure.kind !== kind
				? Promise.reject(new KindMismatchError(message.method))
				: call(message.method, message.params, ctx);

		if (kind === 'notification') {
			await outcome;

			return undefined;
		}

		const { id } = message as RequestObject;

		return outcome.then(
			(value) => success(id, (value ?? null) as Defined),
			(thrown: unknown) => error(id, toJsonRpcError(thrown)),
		);
	};

	return { contract, call, dispatch };
}
