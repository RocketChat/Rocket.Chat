import { LivechatDepartment, LivechatDepartmentAgents } from '@rocket.chat/models';
import { getMonitoredUnitIds } from '@rocket.chat/omni-core-ee';

export const getDepartmentsWhichUserCanAccess = async (userId: string, includeDisabled = false): Promise<string[]> => {
	const agentDepartmentIds = await LivechatDepartmentAgents.findByAgentId(userId, { projection: { departmentId: 1 } })
		.map(({ departmentId }) => departmentId)
		.toArray();

	const monitoredUnitIds = await getMonitoredUnitIds(userId);
	const options = { projection: { _id: 1 } };
	const monitoredDepartmentIds = await (
		includeDisabled
			? LivechatDepartment.findByUnitIds(monitoredUnitIds, options)
			: LivechatDepartment.findActiveByUnitIds(monitoredUnitIds, options)
	)
		.map(({ _id }) => _id)
		.toArray();

	return [...new Set([...agentDepartmentIds, ...monitoredDepartmentIds])];
};
