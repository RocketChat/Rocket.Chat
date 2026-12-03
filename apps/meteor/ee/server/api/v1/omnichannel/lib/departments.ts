import { LivechatDepartment, LivechatDepartmentAgents, LivechatUnitMonitors } from '@rocket.chat/models';

import { helperLogger } from '../../../../lib/omnichannel/logger';

export const getDepartmentsWhichUserCanAccess = async (userId: string, includeDisabled = false): Promise<string[]> => {
	const departments = await LivechatDepartmentAgents.find(
		{
			agentId: userId,
		},
		{
			projection: {
				departmentId: 1,
			},
		},
	).toArray();

	const monitoredUnitIds = await LivechatUnitMonitors.findByMonitorId(userId)
		.map(({ unitId }) => unitId)
		.toArray();
	const monitoredDepartments = await (
		includeDisabled ? LivechatDepartment.findByUnitIds(monitoredUnitIds, {}) : LivechatDepartment.findActiveByUnitIds(monitoredUnitIds, {})
	).toArray();
	const combinedDepartments = [
		...departments.map((department) => department.departmentId),
		...monitoredDepartments.map((department) => department._id),
	];

	return [...new Set(combinedDepartments)];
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

	const monitoredUnitIds = await LivechatUnitMonitors.findByMonitorId(userId)
		.map(({ unitId }) => unitId)
		.toArray();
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
