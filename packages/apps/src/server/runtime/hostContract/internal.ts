import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

export const internalHandlers: Handlers<(typeof hostContract)['internal'], HostContext> = {
	getUsernamesOfRoomById: ({ ctx, input }) => ctx.bridges.getInternalBridge().doGetUsernamesOfRoomById(input.roomId),
};
