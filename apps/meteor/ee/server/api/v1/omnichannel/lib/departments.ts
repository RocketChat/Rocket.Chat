import { LivechatDepartment, LivechatDepartmentAgents } from '@rocket.chat/models';
import { getMonitoredUnitIds } from '@rocket.chat/omni-core-ee';

import { helperLogger } from '../../../../lib/omnichannel/logger';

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

export const hasAccessToDepartment = async (userId: string, departmentId: string): Promise<boolean> => {
	const department = await LivechatDepartmentAgents.findOneByAgentIdAndDepartmentId(userId, departmentId, { projection: { _id: 1 } });
	if (department) {
		helperLogger.debug({
			msg: 'User has access to department as agent',
			userId,
			departmentId,
		});
		return true;
	}

	const monitoredUnitIds = await getMonitoredUnitIds(userId);
	const monitorAccess = !!(await LivechatDepartment.findOneEnabledByIdAndParentIds(departmentId, monitoredUnitIds, {
		projection: { _id: 1 },
	}));
	helperLogger.debug({
		msg: 'User monitor access status for department',
		userId,
		departmentId,
		hasAccess: monitorAccess,
	});
	return monitorAccess;
};
