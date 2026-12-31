import { AppEvents, Apps } from '@rocket.chat/apps';
import type { ILivechatAvailabilityChangedContext } from '@rocket.chat/apps-engine/definition/livechat';
import { LivechatDepartmentAgents } from '@rocket.chat/models';

import { livechatLogger } from './logger';

async function getDepartmentIds(agentId: string): Promise<string[] | undefined> {
	try {
		const memberships = await LivechatDepartmentAgents.findByAgentId(agentId, { projection: { departmentId: 1 } }).toArray();
		const ids = memberships.map(({ departmentId }) => departmentId);
		if (ids.length && ids.every((id) => typeof id === 'string' && id.trim().length > 0)) {
			return [...new Set(ids)];
		}
	} catch {
		// A failed lookup must not suppress the global invalidation.
	}
	return undefined;
}

export async function notifyLivechatAvailabilityChanged(
	reason: ILivechatAvailabilityChangedContext['reason'],
	agentId?: string,
): Promise<void> {
	try {
		const apps = Apps.self;
		const event = AppEvents.IPostLivechatAvailabilityChanged;
		if (!apps?.isLoaded() || !apps.getManager().getListenerManager().getListeners(event).length) {
			return;
		}

		const departmentIds = reason === 'agent-status' && agentId ? await getDepartmentIds(agentId) : undefined;
		await apps.triggerEvent(event, departmentIds ? { reason, departmentIds } : { reason });
	} catch {
		livechatLogger.error('Failed to notify apps of a livechat availability change');
	}
}
