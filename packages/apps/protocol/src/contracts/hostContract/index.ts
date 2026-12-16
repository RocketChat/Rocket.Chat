import { appResource } from './appResource';
import { email } from './email';
import { http } from './http';
import { livechat } from './livechat';
import { message } from './message';
import { moderation } from './moderation';
import { persistence } from './persistence';
import { role } from './role';
import { room } from './room';
import { runtime } from './runtime';
import { serverSetting } from './serverSetting';
import { user } from './user';

export const hostContract = {
	appResource,
	email,
	http,
	livechat,
	message,
	moderation,
	persistence,
	role,
	room,
	runtime,
	serverSetting,
	user,
};

export type HostContract = typeof hostContract;
