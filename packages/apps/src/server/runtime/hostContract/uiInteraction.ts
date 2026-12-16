import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';
import { withOwnAppId } from './ownAppId';

export const uiInteractionHandlers: Handlers<(typeof hostContract)['uiInteraction'], HostContext> = {
	notifyUser: ({ ctx, input }) => {
		const { view } = input.interaction as { view?: object };
		const interaction = { ...input.interaction, appId: ctx.appId, ...(view && { view: withOwnAppId(view, ctx.appId) }) };

		return ctx.bridges.getUiInteractionBridge().doNotifyUser(input.user, interaction, ctx.appId);
	},
};
