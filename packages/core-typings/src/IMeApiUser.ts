import * as z from 'zod';

import { IUserCalendarSchema, IUserSchema } from './IUser.js';
import { TimestampSchema } from './utils.js';

/**
 * Public service fields exposed by getUserInfo (password hash is never leaked).
 */
export const IMeApiUserServicesSchema = z
	.object({
		github: z.record(z.string(), z.unknown()).optional(),
		gitlab: z.record(z.string(), z.unknown()).optional(),
		email2fa: z.object({ enabled: z.boolean(), changedAt: TimestampSchema.optional() }).optional(),
		totp: z.object({ enabled: z.boolean() }).optional(),
		password: z.object({ exists: z.boolean() }),
		email: z
			.object({
				verificationTokens: z.array(z.object({ token: z.string(), address: z.string(), when: TimestampSchema })).optional(),
			})
			.optional(),
		cloud: z.object({ accessToken: z.string().optional(), refreshToken: z.string().optional(), expiresAt: TimestampSchema }).optional(),
		resume: z.object({ loginTokens: z.array(z.record(z.string(), z.unknown())).optional() }).optional(),
		emailCode: z.array(z.object({ code: z.string(), expire: TimestampSchema })).optional(),
	})
	.describe('Public service fields exposed by getUserInfo (password hash is never leaked).');

export type IMeApiUserServices = z.infer<typeof IMeApiUserServicesSchema>;

/**
 * User document fields projected by getBaseUserFields() plus full `services` (e.g. GET /api/v1/me),
 * after getUserInfo() reshapes `settings`, `services`, `email`, and adds `avatarUrl` / `isOAuthUser`.
 */
const MeProjectedUserFieldsSchema = IUserSchema.pick({
	name: true,
	username: true,
	nickname: true,
	emails: true,
	phones: true,
	status: true,
	statusDefault: true,
	statusText: true,
	statusSource: true,
	presenceDisabledByAdmin: true,
	statusExpiresAt: true,
	statusConnection: true,
	bio: true,
	avatarOrigin: true,
	utcOffset: true,
	language: true,
	roles: true,
	active: true,
	defaultRoom: true,
	customFields: true,
	requirePasswordChange: true,
	requirePasswordChangeReason: true,
	banners: true,
	_updatedAt: true,
	avatarETag: true,
	abacAttributes: true,
	oauth: true,
	createdAt: true,
	lastLogin: true,
	ldap: true,
}).partial();

export const IMeApiUserSchema = MeProjectedUserFieldsSchema.extend({
	_id: z.string(),
	avatarUrl: z.string(),
	isOAuthUser: z.boolean(),
	settings: z.object({
		profile: z.record(z.string(), z.unknown()),
		preferences: z.record(z.string(), z.unknown()).optional(),
		calendar: IUserCalendarSchema,
	}),
	email: z.string().optional(),
	services: IMeApiUserServicesSchema.optional(),
	/** Present when projected via getBaseUserFields (not on IUser). */
	enableAutoAway: z.boolean().optional().describe('Present when projected via getBaseUserFields (not on IUser).'),
	/** Present when projected via getBaseUserFields (not on IUser). */
	idleTimeLimit: z.number().optional().describe('Present when projected via getBaseUserFields (not on IUser).'),
	/** Present when projected via getBaseUserFields (not on IUser). */
	statusLivechat: z.string().optional().describe('Present when projected via getBaseUserFields (not on IUser).'),
	/** Present when projected via getBaseUserFields (not on IUser). */
	openBusinessHours: z.array(z.string()).optional().describe('Present when projected via getBaseUserFields (not on IUser).'),
});

export type IMeApiUser = z.infer<typeof IMeApiUserSchema>;
