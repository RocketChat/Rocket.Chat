import { appResource } from './appResource';
import { email } from './email';
import { http } from './http';
import { livechat } from './livechat';
import { message } from './message';
import { moderation } from './moderation';
import { role } from './role';
import { room } from './room';
import { runtime } from './runtime';
import { user } from './user';

export const hostContract = { appResource, email, http, livechat, message, moderation, role, room, runtime, user };

export type HostContract = typeof hostContract;
