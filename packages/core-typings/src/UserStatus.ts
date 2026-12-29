import * as z from 'zod';

export enum UserStatus {
	ONLINE = 'online',
	AWAY = 'away',
	OFFLINE = 'offline',
	BUSY = 'busy',
	DISABLED = 'disabled',
}

export const UserStatusSchema = z.enum(UserStatus);

export const PresenceSourceSchema = z.enum(['internal', 'external', 'manual']);

export type PresenceSource = z.infer<typeof PresenceSourceSchema>;
