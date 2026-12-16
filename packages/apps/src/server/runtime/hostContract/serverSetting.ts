import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

export const serverSettingHandlers: Handlers<(typeof hostContract)['serverSetting'], HostContext> = {
	getOneById: ({ ctx, input }) => ctx.bridges.getServerSettingBridge().doGetOneById(input.id, ctx.appId),
	hideGroup: ({ ctx, input }) => ctx.bridges.getServerSettingBridge().doHideGroup(input.name, ctx.appId),
	hideSetting: ({ ctx, input }) => ctx.bridges.getServerSettingBridge().doHideSetting(input.id, ctx.appId),
	isReadableById: ({ ctx, input }) => ctx.bridges.getServerSettingBridge().doIsReadableById(input.id, ctx.appId),
	updateOne: ({ ctx, input }) => ctx.bridges.getServerSettingBridge().doUpdateOne(input.setting, ctx.appId),
	incrementValue: ({ ctx, input }) => ctx.bridges.getServerSettingBridge().doIncrementValue(input.id, input.value, ctx.appId),
};
