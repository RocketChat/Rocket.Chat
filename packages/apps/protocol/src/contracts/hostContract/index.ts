import { email } from './email';
import { message } from './message';
import { role } from './role';
import { runtime } from './runtime';

export const hostContract = { email, message, role, runtime };

export type HostContract = typeof hostContract;
