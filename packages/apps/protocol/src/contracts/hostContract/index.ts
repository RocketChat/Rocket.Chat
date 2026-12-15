import { email } from './email';
import { message } from './message';
import { role } from './role';
import { room } from './room';
import { runtime } from './runtime';

export const hostContract = { email, message, role, room, runtime };

export type HostContract = typeof hostContract;
