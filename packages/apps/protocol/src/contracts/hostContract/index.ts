import { email } from './email';
import { role } from './role';
import { runtime } from './runtime';

export const hostContract = { email, role, runtime };

export type HostContract = typeof hostContract;
