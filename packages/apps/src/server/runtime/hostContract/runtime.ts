import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

export const runtimeHandlers: Handlers<(typeof hostContract)['runtime'], HostContext> = {
	ready: ({ ctx }) => ctx.onReady(),
	log: ({ ctx, input }) => ctx.onLog(input.params),
	unhandledRejection: ({ ctx, input }) => ctx.onUnhandledError('unhandledRejection', input.error),
	uncaughtException: ({ ctx, input }) => ctx.onUnhandledError('uncaughtException', input.error),
};
