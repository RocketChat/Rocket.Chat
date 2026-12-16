import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import { use, type Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';
import { skipWhileRestarting } from './skipWhileRestarting';

export const appResourceHandlers: Handlers<(typeof hostContract)['appResource'], HostContext> = {
	provideSlashCommand: use(skipWhileRestarting, ({ ctx, input }) =>
		ctx.getAppResourceBridge().doProvideSlashCommand(input.command, ctx.appId),
	),
	modifySlashCommand: ({ ctx, input }) => ctx.getAppResourceBridge().doModifySlashCommand(input.command, ctx.appId),
	enableSlashCommand: ({ ctx, input }) => ctx.getAppResourceBridge().doEnableSlashCommand(input.command, ctx.appId),
	disableSlashCommand: ({ ctx, input }) => ctx.getAppResourceBridge().doDisableSlashCommand(input.command, ctx.appId),
	provideApi: use(skipWhileRestarting, ({ ctx, input }) => ctx.getAppResourceBridge().doProvideApi(input.api, ctx.appId)),
	listApis: ({ ctx }) => ctx.getAppResourceBridge().doListApis(ctx.appId),
	registerProcessors: use(skipWhileRestarting, ({ ctx, input }) =>
		ctx.getAppResourceBridge().doRegisterProcessors(input.processors, ctx.appId),
	),
	registerActionButton: use(skipWhileRestarting, ({ ctx, input }) =>
		ctx.getAppResourceBridge().doRegisterActionButton(input.button, ctx.appId),
	),
	registerExternalComponent: use(skipWhileRestarting, ({ ctx, input }) =>
		ctx.getAppResourceBridge().doRegisterExternalComponent(input.externalComponent, ctx.appId),
	),
	provideVideoConfProvider: use(skipWhileRestarting, ({ ctx, input }) =>
		ctx.getAppResourceBridge().doProvideVideoConfProvider(input.provider, ctx.appId),
	),
	registerOutboundProvider: use(skipWhileRestarting, ({ ctx, input }) =>
		ctx.getAppResourceBridge().doRegisterOutboundProvider({ ...input.provider, appId: ctx.appId }, ctx.appId),
	),
	provideSetting: use(skipWhileRestarting, ({ ctx, input }) => ctx.getAppResourceBridge().doProvideSetting(input.setting, ctx.appId)),
	getSettingById: ({ ctx, input }) => ctx.getAppResourceBridge().doGetSettingById(input.id, ctx.appId),
	updateSettingValue: ({ ctx, input }) => ctx.getAppResourceBridge().doUpdateSettingValue(input.id, input.value, ctx.appId),
	updateSettingSelectOptions: ({ ctx, input }) =>
		ctx.getAppResourceBridge().doUpdateSettingSelectOptions(input.id, input.values, ctx.appId),
};
