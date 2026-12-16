import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

export const uploadHandlers: Handlers<(typeof hostContract)['upload'], HostContext> = {
	getById: ({ ctx, input }) => ctx.bridges.getUploadBridge().doGetById(input.id, ctx.appId),
	getBuffer: ({ ctx, input }) => ctx.bridges.getUploadBridge().doGetBuffer(input.upload, ctx.appId),
	createUpload: ({ ctx, input }) => ctx.bridges.getUploadBridge().doCreateUpload(input.details, input.buffer, ctx.appId),
};
