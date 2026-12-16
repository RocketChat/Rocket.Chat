import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import type { Handlers } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';

export const environmentalVariableHandlers: Handlers<(typeof hostContract)['environmentalVariable'], HostContext> = {
	getValueByName: ({ ctx, input }) => ctx.bridges.getEnvironmentalVariableBridge().doGetValueByName(input.envVarName, ctx.appId),
	isReadable: ({ ctx, input }) => ctx.bridges.getEnvironmentalVariableBridge().doIsReadable(input.envVarName, ctx.appId),
	isSet: ({ ctx, input }) => ctx.bridges.getEnvironmentalVariableBridge().doIsSet(input.envVarName, ctx.appId),
};
