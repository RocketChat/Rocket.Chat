import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

export const uiInteractionHandlers: Handlers<(typeof hostContract)['uiInteraction'], HostContext> = {
	notifyUser: ({ ctx, input }) => ctx.bridges.getUiInteractionBridge().doNotifyUser(input.user, input.interaction, ctx.appId),
};
