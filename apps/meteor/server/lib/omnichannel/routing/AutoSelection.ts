import type { IRoutingMethod, RoutingMethodConfig, SelectedAgent } from '@rocket.chat/core-typings';
import { LivechatDepartmentAgents, Users } from '@rocket.chat/models';
import { isTruthy } from '@rocket.chat/tools';

import { settings } from '../../../settings';
import { callbacks } from '../../callbacks';
import { RoutingManager } from '../RoutingManager';

/* Auto Selection Queuing method:
 *
 * default method where the agent with the least number
 * of open chats is paired with the incoming livechat
 */
class AutoSelection implements IRoutingMethod {
	config: RoutingMethodConfig;

	constructor() {
		this.config = {
			previewRoom: false,
			showConnecting: false,
			showQueue: false,
			showQueueLink: true,
			returnQueue: false,
			enableTriggerAction: true,
			autoAssignAgent: true,
		};
	}

	async getNextAgent(department?: string, ignoreAgentId?: string): Promise<SelectedAgent | null | undefined> {
		const extraQuery = await callbacks.run('livechat.applySimultaneousChatRestrictions', undefined, {
			...(department ? { departmentId: department } : {}),
		});
		if (department) {
			const departmentUsernames = await LivechatDepartmentAgents.findByDepartmentId(department, { projection: { username: 1 } })
				.map(({ username }) => username)
				.toArray();
			if (!departmentUsernames.length) {
				return;
			}

			const isLivechatEnabledWhenAgentIdle = settings.get<boolean>('Livechat_enabled_when_agent_idle');
			const acceptChatsWithNoAgents = settings.get<boolean>('Livechat_accept_chats_with_no_agents');
			const onlineUsernames = await Users.findOnlineUserFromList(
				departmentUsernames,
				isLivechatEnabledWhenAgentIdle,
				acceptChatsWithNoAgents,
			)
				.map(({ username }) => username)
				.toArray();
			const unavailableUsernames = (
				await Users.getUnavailableAgents(department, extraQuery, isLivechatEnabledWhenAgentIdle, acceptChatsWithNoAgents)
			).map(({ username }) => username);

			return LivechatDepartmentAgents.getNextAgentForDepartment(
				department,
				onlineUsernames.filter(isTruthy),
				unavailableUsernames,
				ignoreAgentId,
			);
		}

		return Users.getNextAgent(
			ignoreAgentId,
			extraQuery,
			settings.get<boolean>('Livechat_enabled_when_agent_idle'),
			settings.get<boolean>('Livechat_accept_chats_with_no_agents'),
		);
	}
}

RoutingManager.registerMethod('Auto_Selection', AutoSelection);
