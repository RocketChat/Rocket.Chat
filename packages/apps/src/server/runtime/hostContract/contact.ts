import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

export const contactHandlers: Handlers<(typeof hostContract)['contact'], HostContext> = {
	getById: ({ ctx, input }) => ctx.bridges.getContactBridge().doGetById(input.contactId, ctx.appId),
	verifyContact: ({ ctx, input }) => ctx.bridges.getContactBridge().doVerifyContact(input.verifyContactChannelParams, ctx.appId),
	addContactEmail: ({ ctx, input }) => ctx.bridges.getContactBridge().doAddContactEmail(input.contactId, input.email, ctx.appId),
};
