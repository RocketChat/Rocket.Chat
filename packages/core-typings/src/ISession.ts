import * as z from 'zod';

import { IRocketChatRecordSchema } from './IRocketChatRecord.js';
import { IUserSchema } from './IUser.js';
import { TimestampSchema } from './utils.js';

export const ISessionDeviceSchema = z.object({
	type: z.string(),
	name: z.string(),
	longVersion: z.string(),
	os: z.object({
		name: z.string(),
		// Empty values are stripped at capture time (SAUMonitor.removeEmptyProps), so version may be absent at runtime.
		version: z.string().optional(),
	}),
	version: z.string(),
});

export type ISessionDevice = z.infer<typeof ISessionDeviceSchema>;

export const ISessionSchema = IRocketChatRecordSchema.extend({
	type: z.enum(['session', 'computed-session', 'user_daily']),
	mostImportantRole: z.string(),
	userId: z.string(),
	lastActivityAt: TimestampSchema.optional(),
	device: ISessionDeviceSchema.optional(),
	roles: z.array(z.string()),
	year: z.number(),
	month: z.number(),
	day: z.number(),
	instanceId: z.string(),
	sessionId: z.string(),
	createdAt: TimestampSchema,
	host: z.string(),
	ip: z.string(),
	loginAt: TimestampSchema,
	logoutAt: TimestampSchema.optional(),
	closedAt: TimestampSchema.optional(),
	logoutBy: z.string().optional(),
	loginToken: z.string().optional(),
	searchTerm: z.string(),
});

export type ISession = z.infer<typeof ISessionSchema>;

type SessionAggregationResult = {
	year: number;
	month: number;
	day: number;
};

export type UserSessionAggregationResult = SessionAggregationResult & {
	data: UserSessionAggregation[];
};

export type DeviceSessionAggregationResult = SessionAggregationResult & {
	data: DeviceSessionAggregation[];
};

export type OSSessionAggregationResult = SessionAggregationResult & {
	data: OSSessionAggregation[];
};

export type UserSessionAggregation = Pick<ISession, '_id'> & {
	count: number;
	sessions: number;
	roles: { role: string; count: number; sessions: number; time: number }[];
};

export type DeviceSessionAggregation = Pick<ISession, '_id'> & {
	type: string;
	name: string;
	version: string;
	count: number;
	time: number;
};

export type OSSessionAggregation = Pick<ISession, '_id'> & {
	name: string;
	version: string;
	count: number;
	time: number;
};

export const DeviceManagementSessionSchema = ISessionSchema.pick({
	_id: true,
	sessionId: true,
	device: true,
	host: true,
	ip: true,
	logoutAt: true,
	userId: true,
	loginAt: true,
}).extend({
	current: z.boolean().optional(),
});

export type DeviceManagementSession = z.infer<typeof DeviceManagementSessionSchema>;

export const DeviceManagementPopulatedSessionSchema = DeviceManagementSessionSchema.extend({
	// The users $lookup uses preserveNullAndEmptyArrays, so an unmatched session has no _user.
	_user: IUserSchema.pick({ name: true, username: true, avatarETag: true, avatarOrigin: true }).optional(),
});

export type DeviceManagementPopulatedSession = z.infer<typeof DeviceManagementPopulatedSessionSchema>;
