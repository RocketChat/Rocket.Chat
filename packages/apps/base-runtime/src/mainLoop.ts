import process from 'node:process';

import { _zPING } from '@rocket.chat/apps/protocol/dist/framing/control';
import { ErrorCode } from '@rocket.chat/apps/protocol/dist/framing/errors';
import { JsonRpcError, isNotificationObject, type SuccessObject } from '@rocket.chat/apps/protocol/dist/framing/jsonrpc';

import apiHandler from './handlers/api-handler';
import handleApp from './handlers/app/handler';
import outboundMessageHandler from './handlers/outboundcomms-handler';
import handleScheduler from './handlers/scheduler-handler';
import slashcommandHandler from './handlers/slashcommand-handler';
import videoConferenceHandler from './handlers/videoconference-handler';
import { Logger } from './lib/logger';
import * as Messenger from './lib/messenger';
import type { RequestContext } from './lib/requestContext';
import { applySecureFieldsDeep } from './lib/secureFields';

type Handlers = {
	app: typeof handleApp;
	api: typeof apiHandler;
	slashcommand: typeof slashcommandHandler;
	videoconference: typeof videoConferenceHandler;
	outboundCommunication: typeof outboundMessageHandler;
	scheduler: typeof handleScheduler;
};

async function requestRouter(message: Messenger.JsonRpcRequest): Promise<void> {
	const methodHandlers: Handlers = {
		app: handleApp,
		api: apiHandler,
		slashcommand: slashcommandHandler,
		videoconference: videoConferenceHandler,
		outboundCommunication: outboundMessageHandler,
		scheduler: handleScheduler,
	};

	// We're not handling notifications at the moment
	if (isNotificationObject(message)) {
		return Messenger.sendInvalidRequestError();
	}

	const { id, method } = message;

	const logger = new Logger(method);

	const context: RequestContext = Object.assign(message, {
		context: { logger },
	});

	const [methodPrefix] = method.split(':') as [keyof Handlers];
	const handler = methodHandlers[methodPrefix];

	if (!handler) {
		return Messenger.errorResponse(
			{
				error: { message: 'Method not found', code: ErrorCode.METHOD_NOT_FOUND },
				id,
			},
			context,
		);
	}

	const result = await handler(context).catch((reason) =>
		JsonRpcError.internalError({ cause: reason instanceof Error ? reason.toString() : reason }),
	);

	if (result instanceof JsonRpcError) {
		return Messenger.errorResponse({ id, error: result }, context);
	}

	return Messenger.successResponse({ id, result }, context);
}

function handleResponse(response: Messenger.JsonRpcResponse): void {
	let payload: { error: Error } | { detail: SuccessObject };

	if (Messenger.isErrorResponse(response)) {
		payload = { error: new Error(response.error.message) };
	} else {
		payload = { detail: response };
	}

	Messenger.RPCResponseObserver.emit(`response:${response.id}`, payload);
}

async function handleIncomingMessage(message: unknown): Promise<void> {
	try {
		// Process PING command first as it is not JSON RPC
		if (message === _zPING) {
			Messenger.pongResponse();
			return;
		}

		const JSONRPCMessage = Messenger.parseMessage(applySecureFieldsDeep(message));

		if (Messenger.isRequest(JSONRPCMessage)) {
			void requestRouter(JSONRPCMessage);
			return;
		}

		if (Messenger.isResponse(JSONRPCMessage)) {
			handleResponse(JSONRPCMessage);
		}
	} catch (error) {
		if (Messenger.isErrorResponse(error)) {
			// The thrown error object holds a wire code, a plain number, because it describes a message from the other side.
			await Messenger.errorResponse({ ...error, error: error.error as Messenger.ErrorResponseDescriptor['error'] });
		} else {
			await Messenger.sendParseError();
		}
	}
}

/**
 * The platform-agnostic message loop shared by every runtime.
 *
 * Adapters are expected to wire up their platform seams — sandbox
 * `require`/globals, error listeners — during bootstrap and only then invoke
 * this loop. It receives messages from the host over the IPC channel and
 * dispatches them to the shared handlers.
 */
export function startMainLoop(): void {
	process.on('message', (message) => void handleIncomingMessage(message));

	// Without a connected IPC channel this process has no host to serve; exit
	// instead of lingering as an orphan when the host dies or disconnects
	process.on('disconnect', () => process.exit(0));

	if (!process.connected) {
		process.exit(0);
	}

	// The host waits for this notification before sending any message
	Messenger.sendNotification({ method: 'runtime.ready', params: {} });
}
