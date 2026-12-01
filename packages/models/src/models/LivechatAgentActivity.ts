import type { ILivechatAgentActivity, IServiceHistory, RocketChatRecordDeleted } from '@rocket.chat/core-typings';
import type { ILivechatAgentActivityModel } from '@rocket.chat/model-typings';
import { format } from 'date-fns/format';
import { parseISO } from 'date-fns/parseISO';
import type { AggregationCursor, Collection, Document, FindCursor, Db, WithId, IndexDescription, UpdateResult } from 'mongodb';

import { BaseRaw } from './BaseRaw';
import { readSecondaryPreferred } from '../readSecondaryPreferred';

export class LivechatAgentActivityRaw extends BaseRaw<ILivechatAgentActivity> implements ILivechatAgentActivityModel {
	constructor(db: Db, trash?: Collection<RocketChatRecordDeleted<ILivechatAgentActivity>>) {
		super(db, 'livechat_agent_activity', trash);
	}

	override modelIndexes(): IndexDescription[] {
		return [{ key: { date: 1 } }, { key: { agentId: 1, date: 1 }, unique: true }];
	}

	findOneByAgendIdAndDate(agentId: string, date: ILivechatAgentActivity['date']): Promise<ILivechatAgentActivity | null> {
		return this.findOne({ agentId, date });
	}

	async createOrUpdate(
		data: Partial<Pick<ILivechatAgentActivity, 'date' | 'agentId' | 'lastStartedAt'>> = {},
	): Promise<null | WithId<ILivechatAgentActivity>> {
		const { date, agentId, lastStartedAt } = data;

		if (!date || !agentId) {
			return null;
		}

		return this.findOneAndUpdate(
			{ agentId, date },
			{
				$unset: {
					lastStoppedAt: 1,
				},
				$set: {
					lastStartedAt: lastStartedAt || new Date(),
				},
				$setOnInsert: {
					date,
					agentId,
				},
			},
			{ upsert: true },
		);
	}

	updateLastStoppedAt({
		agentId,
		date,
		lastStoppedAt,
		availableTime,
	}: Pick<ILivechatAgentActivity, 'date' | 'agentId' | 'lastStoppedAt' | 'availableTime'>): Promise<UpdateResult | Document> {
		const query = {
			agentId,
			date,
		};
		const update = {
			$inc: { availableTime },
			$set: {
				lastStoppedAt,
			},
		};
		return this.updateMany(query, update);
	}

	updateServiceHistory({
		agentId,
		date,
		serviceHistory,
	}: Pick<ILivechatAgentActivity, 'date' | 'agentId'> & { serviceHistory: IServiceHistory }): Promise<UpdateResult | Document> {
		const query = {
			agentId,
			date,
		};
		const update = {
			$addToSet: {
				serviceHistory,
			},
		};
		return this.updateMany(query, update);
	}

	findOpenSessions(): FindCursor<ILivechatAgentActivity> {
		const query = {
			lastStoppedAt: { $exists: false },
		};

		return this.find(query);
	}

	findAllAverageAvailableServiceTime({ date, departmentId }: { date: Date; departmentId?: string }): Promise<
		{
			averageAvailableServiceTimeInSeconds: number;
		}[]
	> {
		const match = { $match: { date } };
		const lookup = {
			$lookup: {
				from: 'rocketchat_livechat_department_agents',
				localField: 'agentId',
				foreignField: 'agentId',
				as: 'departments',
			},
		};
		const unwind = {
			$unwind: {
				path: '$departments',
				preserveNullAndEmptyArrays: true,
			},
		};
		const departmentsMatch = {
			$match: {
				'departments.departmentId': departmentId,
			},
		};
		const sumAvailableTimeWithCurrentTime = {
			$sum: [{ $divide: [{ $subtract: [new Date(), '$lastStartedAt'] }, 1000] }, '$availableTime'],
		};
		const group = {
			$group: {
				_id: null,
				allAvailableTimeInSeconds: {
					$sum: {
						$cond: [{ $ifNull: ['$lastStoppedAt', false] }, '$availableTime', sumAvailableTimeWithCurrentTime],
					},
				},
				rooms: { $sum: 1 },
			},
		};

		const project = {
			$project: {
				averageAvailableServiceTimeInSeconds: {
					$trunc: {
						$cond: [{ $eq: ['$rooms', 0] }, 0, { $divide: ['$allAvailableTimeInSeconds', '$rooms'] }],
					},
				},
			},
		};

		const params = [match] as object[];
		if (departmentId && (departmentId !== 'undefined' || departmentId !== undefined)) {
			params.push(lookup);
			params.push(unwind);
			params.push(departmentsMatch);
		}
		params.push(group);
		params.push(project);
		return this.col
			.aggregate<{
				averageAvailableServiceTimeInSeconds: number;
			}>(params, { readPreference: readSecondaryPreferred() })
			.toArray();
	}

	findAvailableServiceTimeHistory(p: {
		start: string;
		end: string;
		fullReport: boolean;
		onlyCount: true;
		options?: { sort?: Record<string, number>; offset?: number; count?: number };
	}): AggregationCursor<{ total: number }>;

	findAvailableServiceTimeHistory(p: {
		start: string;
		end: string;
		fullReport: boolean;
		onlyCount?: false;
		options?: { sort?: Record<string, number>; offset?: number; count?: number };
	}): AggregationCursor<{ username: string; availableTimeInSeconds: number; serviceHistory?: IServiceHistory[] }>;

	findAvailableServiceTimeHistory({
		start,
		end,
		fullReport,
		onlyCount = false,
		options = {},
	}: {
		start: string;
		end: string;
		fullReport: boolean;
		onlyCount?: boolean;
		options?: { sort?: Record<string, number>; offset?: number; count?: number };
	}):
		| AggregationCursor<{ username: string; availableTimeInSeconds: number; serviceHistory?: IServiceHistory[] }>
		| AggregationCursor<{ total: number }> {
		const match = {
			$match: {
				date: {
					$gte: parseInt(format(parseISO(start), 'yyyyMMdd')),
					$lte: parseInt(format(parseISO(end), 'yyyyMMdd')),
				},
			},
		};
		const lookup = {
			$lookup: {
				from: 'users',
				localField: 'agentId',
				foreignField: '_id',
				as: 'user',
			},
		};
		const unwind = {
			$unwind: {
				path: '$user',
			},
		};
		const group = {
			$group: {
				_id: { _id: '$user._id', username: '$user.username' },
				serviceHistory: { $first: '$serviceHistory' },
				availableTimeInSeconds: { $sum: '$availableTime' },
			},
		};
		const project = {
			$project: {
				_id: 0,
				username: '$_id.username',
				availableTimeInSeconds: 1,
				...(fullReport && { serviceHistory: 1 }),
			},
		};

		const sort = { $sort: options.sort || { username: 1 } };
		const params = [match, lookup, unwind, group, project, sort] as object[];
		if (onlyCount) {
			params.push({ $count: 'total' });
			return this.col.aggregate<{ total: number }>(params);
		}
		if (options.offset) {
			params.push({ $skip: options.offset });
		}
		if (options.count) {
			params.push({ $limit: options.count });
		}
		return this.col.aggregate<{ username: string; availableTimeInSeconds: number; serviceHistory?: IServiceHistory[] }>(params, {
			allowDiskUse: true,
			readPreference: readSecondaryPreferred(),
		});
	}
}
