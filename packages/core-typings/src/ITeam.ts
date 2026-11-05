import type { Document, FindOptions } from 'mongodb';
import * as z from 'zod';

import { IRocketChatRecordSchema, type IRocketChatRecord } from './IRocketChatRecord.js';
import type { IRole } from './IRole.js';
import { IUserSchema, type IUser } from './IUser.js';
import { TimestampSchema } from './utils.js';

export enum TeamType {
	PUBLIC = 0,
	PRIVATE = 1,
}

export type SortType = -1 | 1;

export const ITeamSchema = z.object({
	...IRocketChatRecordSchema.shape,
	name: z.string(),
	type: z.enum(TeamType),
	roomId: z.string(),
	get createdBy() {
		return IUserSchema.pick({ _id: true, username: true });
	},
	createdAt: TimestampSchema,
});

export type ITeam = z.infer<typeof ITeamSchema>;

export interface ITeamMember extends IRocketChatRecord {
	teamId: string;
	userId: string;
	roles?: Array<IRole['_id']>;
	createdBy: Pick<IUser, '_id' | 'username'>;
	createdAt: Date;
}

// TODO move this definition to a more broader file
export interface IPaginationOptions {
	offset: number;
	count: number;
}

// TODO move this definition to a more broader file
export interface IQueryOptions<T extends Document> {
	sort?: FindOptions<T>['sort'];
}

// TODO move this definition to a more broader file
export interface IRecordsWithTotal<T> {
	records: Array<T>;
	total: number;
}

export interface ITeamStats {
	totalTeams: number;
	totalRoomsInsideTeams: number;
	totalDefaultRoomsInsideTeams: number;
}

// TODO: move to service sdk package
export interface ITeamMemberParams {
	userId: string;
	roles?: Array<IRole['_id']> | null;
}
