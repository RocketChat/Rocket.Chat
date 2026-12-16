import { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import { implement } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';
import { debugMiddleware } from './debugMiddleware';
import { emailHandlers } from './email';
import { httpHandlers } from './http';
import { livechatHandlers } from './livechat';
import { messageHandlers } from './message';
import { roleHandlers } from './role';
import { roomHandlers } from './room';
import { runtimeHandlers } from './runtime';
import { userHandlers } from './user';

export type { HostContext } from './context';

export const hostImplementation = implement<typeof hostContract, HostContext>(
	hostContract,
	{
		email: emailHandlers,
		http: httpHandlers,
		livechat: livechatHandlers,
		message: messageHandlers,
		role: roleHandlers,
		room: roomHandlers,
		runtime: runtimeHandlers,
		user: userHandlers,
	},
	{ use: [debugMiddleware] },
);
