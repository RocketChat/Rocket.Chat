import { LivechatDepartmentAgents } from '@rocket.chat/models';

export function getDepartmentAgentUsernames(departmentId: string): Promise<string[]> {
	return LivechatDepartmentAgents.findByDepartmentId(departmentId, { projection: { username: 1 } })
		.map(({ username }) => username)
		.toArray();
}
