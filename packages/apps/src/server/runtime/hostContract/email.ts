import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

export const emailHandlers: Handlers<(typeof hostContract)['email'], HostContext> = {
	sendEmail: ({ ctx, input }) => ctx.bridges.getEmailBridge().doSendEmail(input.email, ctx.appId),
};
