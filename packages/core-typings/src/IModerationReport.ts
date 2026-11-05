import * as z from 'zod';

import { IMessageSchema } from './IMessage/IMessage.js';
import { IRocketChatRecordSchema } from './IRocketChatRecord.js';
import { IRoomSchema } from './IRoom.js';
import { IUserSchema } from './IUser.js';
import { keyMayBeMissing, TimestampSchema } from './utils.js';

export const IModerationReportSchema = IRocketChatRecordSchema.extend({
	message: IMessageSchema.optional(),
	room: IRoomSchema.pick({ _id: true, name: true, fname: true, t: true, federated: true, prid: true }).optional(),
	reportedUser: IUserSchema.pick({ _id: true, username: true, name: true, emails: true, createdAt: true }).optional(),
	description: z.string(),
	ts: z.union([TimestampSchema, z.string()]),
	reportedBy: IUserSchema.pick({ _id: true, username: true, name: true, createdAt: true }),
	/**
	 * Right now we're assuming neither Room Info or User Info changes.
	 * There's no update method referencing reports as of now (6.3.0-develop).
	 * This means that a possible user or room change will not be reflected in the report.
	 */
	moderationInfo: z
		.object({
			moderatedBy: IUserSchema.shape._id,
			hiddenAt: TimestampSchema,
			action: z.string(),
			reason: z.string(),
		})
		.optional()
		.describe(
			"Right now we're assuming neither Room Info or User Info changes.\nThere's no update method referencing reports as of now (6.3.0-develop).\nThis means that a possible user or room change will not be reflected in the report.",
		),
	_hidden: z.boolean().optional(),
});

export type IModerationReport = z.infer<typeof IModerationReportSchema>;

export type MessageReport = Omit<IModerationReport, 'reportedUser'> & {
	room: Exclude<IModerationReport['room'], undefined>;
	message: Exclude<IModerationReport['message'], undefined>;
};

export type UserReport = Omit<IModerationReport, 'message' | 'room'> & {
	reportedUser: Exclude<IModerationReport['reportedUser'], undefined>;
};

export const IModerationAuditSchema = z.object({
	userId: IUserSchema.shape._id,
	username: keyMayBeMissing(z.union([IUserSchema.shape.username.unwrap(), z.undefined()])),
	name: keyMayBeMissing(z.union([IUserSchema.shape.name.unwrap(), z.undefined()])),
	message: IMessageSchema.shape.msg,
	msgId: IMessageSchema.shape._id,
	roomIds: z.array(IRoomSchema.shape._id),
	ts: IModerationReportSchema.shape.ts,
	rooms: z.array(IModerationReportSchema.shape.room.unwrap()),
	count: z.number(),
	isUserDeleted: z.boolean(),
});

export type IModerationAudit = z.infer<typeof IModerationAuditSchema>;
