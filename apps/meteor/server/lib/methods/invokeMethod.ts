import { ClientSafeError } from '@rocket.chat/core-services';
import type { ServerMethods } from '@rocket.chat/ddp-client';
import { InstanceStatus } from '@rocket.chat/instance-status';
import { Logger } from '@rocket.chat/logger';
import { tracerActiveSpan } from '@rocket.chat/tracing';

import { settings } from '../../settings';
import { getMethodArgs } from '../logger/logPayloads';
import { metrics } from '../metrics';
import { getModifiedHttpHeaders } from '../shared/getModifiedHttpHeaders';

const logger = new Logger('Meteor');

let Log_Trace_Methods: boolean | undefined;
settings.watch<boolean>('Log_Trace_Methods', (value) => {
	Log_Trace_Methods = value;
});

let Log_Trace_Methods_Filter: RegExp | undefined;
settings.watch<string>('Log_Trace_Methods_Filter', (value) => {
	Log_Trace_Methods_Filter = value ? new RegExp(value) : undefined;
});

export type MethodConnection = {
	id: string;
	close: () => void;
	clientAddress: string;
	httpHeaders: Record<string, any>;
};

/** Who calls a method: the user, if any, their login token and the connection the call came in on, if any. */
export type MethodContext = {
	userId?: string;
	token?: string;
	connection: MethodConnection | null;
};

/** What a method sees as `this`. */
export type MethodThis = Readonly<Pick<MethodContext, 'userId' | 'connection'>>;

type MethodHandlers<TServerMethods extends ServerMethods> = {
	[TName in keyof TServerMethods]?: TServerMethods[TName] extends (...args: infer TArgs) => infer TResult
		? (this: MethodThis, ...args: TArgs) => TResult | Promise<Awaited<TResult>>
		: never;
};

type MethodHandler = (this: MethodThis, ...args: any[]) => unknown;

type UntracedMethodHandler = (context: MethodContext, params: unknown[]) => Promise<unknown>;

type RegisteredMethod = { untraced: true; run: UntracedMethodHandler } | { untraced: false; run: MethodHandler };

const registeredMethods = new Map<string, RegisteredMethod>();

const register = (name: string, method: RegisteredMethod): void => {
	if (registeredMethods.has(name)) {
		throw new Error(`A method named '${name}' is already defined`);
	}
	registeredMethods.set(name, method);
};

export const registerMethods = <TServerMethods extends ServerMethods>(methods: MethodHandlers<TServerMethods>): void => {
	Object.entries(methods).forEach(([name, handler]) => {
		if (handler) {
			register(name, { untraced: false, run: handler as MethodHandler });
		}
	});
};

/** Registers a method whose arguments carry credentials, so its calls are neither traced, timed nor logged. */
export const registerUntracedMethod = (name: string, handler: UntracedMethodHandler): void => {
	register(name, { untraced: true, run: handler });
};

const traceConnection = (name: string, { connection, userId }: MethodContext) => {
	if (!Log_Trace_Methods || (Log_Trace_Methods_Filter && !Log_Trace_Methods_Filter.test(name))) {
		return;
	}

	if (!connection) {
		console.log(name, 'no-connection');
		return;
	}

	console.log(name, {
		id: connection.id,
		clientAddress: connection.clientAddress,
		httpHeaders: getModifiedHttpHeaders(connection.httpHeaders),
		userId: userId ?? null,
	});
};

/**
 * Runs a method as the caller in `context`, traced, timed and logged unless it was registered as untraced. Every method
 * call, from a socket, REST or another service, goes through here.
 */
export const invokeMethod = async (context: MethodContext, name: string, params: unknown[]): Promise<unknown> => {
	const registered = registeredMethods.get(name);
	if (!registered) {
		throw new ClientSafeError(404, `Method '${name}' not found`);
	}

	if (registered.untraced) {
		return registered.run(context, params);
	}

	const { userId, connection } = context;
	traceConnection(name, context);

	const method = name === 'stream' ? `${name}:${String(params[0])}` : name;
	const labels = { method, has_connection: String(connection != null), has_user: String(userId != null) };
	const end = metrics.meteorMethods.startTimer(labels);
	const endHistogram = metrics.meteorMethodsSeconds.startTimer(labels);

	logger.method({
		method,
		userId: userId ?? null,
		userAgent: connection?.httpHeaders['user-agent'],
		referer: connection?.httpHeaders.referer,
		remoteIP: connection?.clientAddress,
		instanceId: InstanceStatus.id(),
		...getMethodArgs(name, params),
	});

	return tracerActiveSpan(`Method ${name}`, { attributes: { method: name, userId } }, async () => {
		const result = await registered.run.apply({ userId, connection }, params);
		end();
		endHistogram();
		return result;
	});
};
