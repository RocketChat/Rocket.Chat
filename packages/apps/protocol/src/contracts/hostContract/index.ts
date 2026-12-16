import { appResource } from './appResource';
import { callHistory } from './callHistory';
import { cloudWorkspace } from './cloudWorkspace';
import { contact } from './contact';
import { email } from './email';
import { environmentalVariable } from './environmentalVariable';
import { http } from './http';
import { internal } from './internal';
import { livechat } from './livechat';
import { message } from './message';
import { moderation } from './moderation';
import { oauthApps } from './oauthApps';
import { persistence } from './persistence';
import { role } from './role';
import { room } from './room';
import { runtime } from './runtime';
import { scheduler } from './scheduler';
import { serverSetting } from './serverSetting';
import { thread } from './thread';
import { uiInteraction } from './uiInteraction';
import { upload } from './upload';
import { user } from './user';
import { videoConference } from './videoConference';

export const hostContract = {
	appResource,
	callHistory,
	cloudWorkspace,
	contact,
	email,
	environmentalVariable,
	http,
	internal,
	livechat,
	message,
	moderation,
	oauthApps,
	persistence,
	role,
	room,
	runtime,
	scheduler,
	serverSetting,
	thread,
	uiInteraction,
	upload,
	user,
	videoConference,
};

export type HostContract = typeof hostContract;
