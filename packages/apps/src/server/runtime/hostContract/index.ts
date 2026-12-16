import { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import { implement } from '@rocket.chat/apps/protocol/dist/rpc/server';

import { appResourceHandlers } from './appResource';
import { callHistoryHandlers } from './callHistory';
import { cloudWorkspaceHandlers } from './cloudWorkspace';
import { contactHandlers } from './contact';
import type { HostContext } from './context';
import { debugMiddleware } from './debugMiddleware';
import { emailHandlers } from './email';
import { environmentalVariableHandlers } from './environmentalVariable';
import { httpHandlers } from './http';
import { internalHandlers } from './internal';
import { livechatHandlers } from './livechat';
import { messageHandlers } from './message';
import { moderationHandlers } from './moderation';
import { oauthAppsHandlers } from './oauthApps';
import { persistenceHandlers } from './persistence';
import { roleHandlers } from './role';
import { roomHandlers } from './room';
import { runtimeHandlers } from './runtime';
import { schedulerHandlers } from './scheduler';
import { serverSettingHandlers } from './serverSetting';
import { threadHandlers } from './thread';
import { uiInteractionHandlers } from './uiInteraction';
import { uploadHandlers } from './upload';
import { userHandlers } from './user';
import { videoConferenceHandlers } from './videoConference';

export type { HostContext } from './context';

export const hostImplementation = implement<typeof hostContract, HostContext>(
	hostContract,
	{
		appResource: appResourceHandlers,
		callHistory: callHistoryHandlers,
		cloudWorkspace: cloudWorkspaceHandlers,
		contact: contactHandlers,
		email: emailHandlers,
		environmentalVariable: environmentalVariableHandlers,
		http: httpHandlers,
		internal: internalHandlers,
		livechat: livechatHandlers,
		message: messageHandlers,
		moderation: moderationHandlers,
		oauthApps: oauthAppsHandlers,
		persistence: persistenceHandlers,
		role: roleHandlers,
		room: roomHandlers,
		runtime: runtimeHandlers,
		scheduler: schedulerHandlers,
		serverSetting: serverSettingHandlers,
		thread: threadHandlers,
		uiInteraction: uiInteractionHandlers,
		upload: uploadHandlers,
		user: userHandlers,
		videoConference: videoConferenceHandlers,
	},
	{ use: [debugMiddleware] },
);
