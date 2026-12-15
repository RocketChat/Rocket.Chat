import { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import { implement } from '@rocket.chat/apps/protocol/dist/rpc/server';

import type { HostContext } from './context';
import { debugMiddleware } from './debugMiddleware';
import { emailHandlers } from './email';
import { messageHandlers } from './message';
import { roleHandlers } from './role';
import { runtimeHandlers } from './runtime';

export type { HostContext } from './context';

export const hostImplementation = implement<typeof hostContract, HostContext>(
	hostContract,
	{ email: emailHandlers, message: messageHandlers, role: roleHandlers, runtime: runtimeHandlers },
	{ use: [debugMiddleware] },
);
