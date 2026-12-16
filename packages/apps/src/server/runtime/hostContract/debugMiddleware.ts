import { inspect } from 'node:util';

import type { Middleware } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

/** Log each call of the host contract and its failure, and leave the result as it is. */
export const debugMiddleware: Middleware<HostContext> = async ({ ctx, path, input, next }) => {
	ctx.debug('Handling %s with input %s', path, inspect(input));

	try {
		return await next();
	} catch (error) {
		ctx.debug('Error handling %s: %s', path, inspect(error));

		throw error;
	}
};
