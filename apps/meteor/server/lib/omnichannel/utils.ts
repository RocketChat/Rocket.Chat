import { ILivechatAgentStatus } from '@rocket.chat/core-typings';
import type { ILivechatAgent, IUser } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';
import type { Filter } from 'mongodb';

import { callbacks } from '../callbacks';
import { notifyOnUserChange } from '../notifyListener';
import { businessHourManager } from './business-hour';
import type { AKeyOf } from './localTypes';
import { RoutingManager } from './RoutingManager';

export function showConnecting() {
	return RoutingManager.getConfig()?.showConnecting || false;
}

export async function setUserStatusLivechat(userId: string, status: ILivechatAgentStatus) {
	const previousUser = await Users.findOneById<Pick<ILivechatAgent, '_id' | 'statusLivechat'>>(userId, {
		projection: { statusLivechat: 1 },
	});
	const user = await Users.setLivechatStatus(userId, status);

	if (user.modifiedCount > 0 && previousUser?.statusLivechat !== status) {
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

	return user;
}

export async function setUserStatusLivechatIf(
	userId: string,
	status: ILivechatAgentStatus,
	condition?: Filter<IUser>,
	fields?: AKeyOf<ILivechatAgent>,
) {
	const previousUser = await Users.findOneById<Pick<ILivechatAgent, '_id' | 'statusLivechat'>>(userId, {
		projection: { statusLivechat: 1 },
	});
	const result = await Users.setLivechatStatusIf(userId, status, condition, fields);

	if (result.modifiedCount > 0 && previousUser?.statusLivechat !== status) {
		callbacks.runAsync('livechat.setUserStatusLivechat', { userId, status });
		void notifyOnUserChange({
			id: userId,
			clientAction: 'updated',
			diff: { ...fields, statusLivechat: status },
		});
	}

	return result;
}

export async function allowAgentChangeServiceStatus(statusLivechat: ILivechatAgentStatus, agentId: string) {
	if (statusLivechat !== ILivechatAgentStatus.AVAILABLE) {
		return true;
	}

	return businessHourManager.allowAgentChangeServiceStatus(agentId);
}
