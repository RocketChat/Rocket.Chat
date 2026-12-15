import { email } from './email';
import { message } from './message';
import { role } from './role';
import { room } from './room';
import { runtime } from './runtime';
import { user } from './user';

export const hostContract = { email, message, role, room, runtime, user };

export type HostContract = typeof hostContract;
