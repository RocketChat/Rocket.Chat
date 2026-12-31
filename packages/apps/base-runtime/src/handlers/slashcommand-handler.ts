import type { IRoom } from '@rocket.chat/apps-engine/definition/rooms/IRoom';
import type { ISlashCommand } from '@rocket.chat/apps-engine/definition/slashcommands/ISlashCommand';
import { SlashCommandContext } from '@rocket.chat/apps-engine/definition/slashcommands/SlashCommandContext';
import { JsonRpcError, SERVER_ERROR, type Defined } from '@rocket.chat/apps/protocol/dist/framing/jsonrpc';

import { AppObjectRegistry } from '../AppObjectRegistry';
import type { AppAccessors } from '../lib/accessors/mod';
import { AppAccessorsInstance } from '../lib/accessors/mod';
import type { RequestContext } from '../lib/requestContext';
import createRoom from '../lib/roomFactory';
import { wrapComposedApp } from '../lib/wrapAppForRequest';

export default async function slashCommandHandler(request: RequestContext): Promise<JsonRpcError | Defined> {
	const { method: call, params } = request;
	const { logger } = request.context;

	const [, commandName, method] = call.split(':');

	const command = AppObjectRegistry.get<ISlashCommand>(`slashcommand:${commandName}`);

	if (!command) {
		return new JsonRpcError(`Slashcommand ${commandName} not found`, SERVER_ERROR);
	}

	let result: Awaited<ReturnType<typeof handleExecutor>>;

	logger.debug({ msg: `Command is being executed...`, commandName, method });

	try {
		if (method === 'executor' || method === 'previewer') {
			result = await handleExecutor({ AppAccessorsInstance, request }, command, method, params);
		} else if (method === 'executePreviewItem') {
			result = await handlePreviewItem({ AppAccessorsInstance, request }, command, params);
		} else {
			return new JsonRpcError(`Method ${method} not found on slashcommand ${commandName}`, SERVER_ERROR);
		}

		logger.debug({ msg: `Command was successfully executed.`, commandName, method });
	} catch (error) {
		logger.debug({ msg: `Command was unsuccessful.`, commandName, method, errorMessage: error?.message });

		return new JsonRpcError(error.message, SERVER_ERROR);
	}

	// oxlint-disable-next-line typescript/no-unsafe-return -- result of the app's slashcommand method, untyped because handleExecutor/handlePreviewItem invoke it via call/apply
	return result;
}

type Deps = {
	AppAccessorsInstance: AppAccessors;
	request: RequestContext;
};

/**
 * @param deps Dependencies that need to be injected into the slashcommand
 * @param command The slashcommand that is being executed
 * @param method The method that is being executed
 * @param params The parameters that are being passed to the method
 */
export function handleExecutor(deps: Deps, command: ISlashCommand, method: 'executor' | 'previewer', params: unknown) {
	const executor = command[method];

	if (typeof executor !== 'function') {
		throw new Error(`Method ${method} not found on slashcommand ${command.command}`);
	}

	if (!Array.isArray(params) || typeof params[0] !== 'object' || !params[0]) {
		throw new Error(`First parameter must be an object`);
	}

	const { sender, room, params: args, threadId, triggerId } = params[0] as Record<string, unknown>;

	const context = new SlashCommandContext(
		sender as SlashCommandContext['sender'],
		createRoom(room as IRoom, deps.AppAccessorsInstance.getSenderFn()) as unknown as IRoom,
		args as SlashCommandContext['params'],
		threadId as SlashCommandContext['threadId'],
		triggerId as SlashCommandContext['triggerId'],
	);

	// oxlint-disable-next-line typescript/no-unsafe-return -- Function.prototype.apply returns any because strictBindCallApply is off in this package; the value is the app's executor/previewer result
	return executor.apply(wrapComposedApp(command, deps.request), [
		context,
		deps.AppAccessorsInstance.getReader(),
		deps.AppAccessorsInstance.getModifier(),
		deps.AppAccessorsInstance.getHttp(),
		deps.AppAccessorsInstance.getPersistence(),
	]);
}

/**
 * @param deps Dependencies that need to be injected into the slashcommand
 * @param command The slashcommand that is being executed
 * @param params The parameters that are being passed to the method
 */
export function handlePreviewItem(deps: Deps, command: ISlashCommand, params: unknown) {
	if (typeof command.executePreviewItem !== 'function') {
		throw new Error(`Method  not found on slashcommand ${command.command}`);
	}

	if (!Array.isArray(params) || typeof params[0] !== 'object' || !params[0]) {
		throw new Error(`First parameter must be an object`);
	}

	const [previewItem, { sender, room, params: args, threadId, triggerId }] = params as [Record<string, unknown>, Record<string, unknown>];

	const context = new SlashCommandContext(
		sender as SlashCommandContext['sender'],
		createRoom(room as IRoom, deps.AppAccessorsInstance.getSenderFn()) as unknown as IRoom,
		args as SlashCommandContext['params'],
		threadId as SlashCommandContext['threadId'],
		triggerId as SlashCommandContext['triggerId'],
	);

	// oxlint-disable-next-line typescript/no-unsafe-return -- Function.prototype.call returns any because strictBindCallApply is off in this package; the value is the app's executePreviewItem result
	return command.executePreviewItem.call(
		wrapComposedApp(command, deps.request),
		previewItem,
		context,
		deps.AppAccessorsInstance.getReader(),
		deps.AppAccessorsInstance.getModifier(),
		deps.AppAccessorsInstance.getHttp(),
		deps.AppAccessorsInstance.getPersistence(),
	);
}
