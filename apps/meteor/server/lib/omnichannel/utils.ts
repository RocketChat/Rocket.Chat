import { ILivechatAgentStatus } from '@rocket.chat/core-typings';
import type { ILivechatAgent, IUser } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';
import type { Filter, UpdateResult } from 'mongodb';

import { callbacks } from '../callbacks';
import { notifyOnUserChange } from '../notifyListener';
import { businessHourManager } from './business-hour';
import type { AKeyOf } from './localTypes';
import { RoutingManager } from './RoutingManager';

function toUpdateResult(previousUser: Pick<ILivechatAgent, '_id' | 'statusLivechat'> | null): UpdateResult<IUser> {
	const count = previousUser ? 1 : 0;
	return {
		acknowledged: true,
		matchedCount: count,
		modifiedCount: count,
		upsertedCount: 0,
		upsertedId: null,
	};
}

export function showConnecting() {
	return RoutingManager.getConfig()?.showConnecting || false;
}

export async function setUserStatusLivechat(userId: string, status: ILivechatAgentStatus) {
	const previousUser = await Users.findOneAndUpdate<Pick<ILivechatAgent, '_id' | 'statusLivechat'>>(
		{ _id: userId },
		{
			$set: {
				statusLivechat: status,
				livechatStatusSystemModified: false,
			},
		},
		{
			returnDocument: 'before',
			projection: { statusLivechat: 1 },
		},
	);

	if (previousUser && previousUser.statusLivechat !== status) {
		callbacks.runAsync('livechat.setUserStatusLivechat', { userId, status });
		void notifyOnUserChange({
			id: userId,
			clientAction: 'updated',
			diff: {
				statusLivechat: status,
				livechatStatusSystemModified: false,
			},
		});
	}

	return toUpdateResult(previousUser);
}

export async function setUserStatusLivechatIf(
	userId: string,
	status: ILivechatAgentStatus,
	condition?: Filter<IUser>,
	fields?: AKeyOf<ILivechatAgent>,
) {
	const previousUser = await Users.findOneAndUpdate<Pick<ILivechatAgent, '_id' | 'statusLivechat'>>(
		{ _id: userId, ...condition },
		{
			$set: {
				statusLivechat: status,
				...fields,
			},
		},
		{
			returnDocument: 'before',
			projection: { statusLivechat: 1 },
		},
	);

	if (previousUser && previousUser.statusLivechat !== status) {
		callbacks.runAsync('livechat.setUserStatusLivechat', { userId, status });
		void notifyOnUserChange({
			id: userId,
			clientAction: 'updated',
			diff: { ...fields, statusLivechat: status },
		});
	}

	return toUpdateResult(previousUser);
}

export async function allowAgentChangeServiceStatus(statusLivechat: ILivechatAgentStatus, agentId: string) {
	if (statusLivechat !== ILivechatAgentStatus.AVAILABLE) {
		return true;
	}

	return businessHourManager.allowAgentChangeServiceStatus(agentId);
}
