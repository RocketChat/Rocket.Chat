import { LivechatDepartment, LivechatDepartmentAgents, LivechatUnitMonitors } from '@rocket.chat/models';

import { helperLogger } from '../../../../lib/omnichannel/logger';

export const getDepartmentsWhichUserCanAccess = async (userId: string, includeDisabled = false): Promise<string[]> => {
	const departmentIds = new Set<string>();

	for await (const { departmentId } of LivechatDepartmentAgents.find(
		{
			agentId: userId,
		},
		{
			projection: {
				departmentId: 1,
			},
		},
	)) {
		departmentIds.add(departmentId);
	}

	const monitoredUnitIds = await LivechatUnitMonitors.findByMonitorId(userId)
		.map(({ unitId }) => unitId)
		.toArray();
	const options = { projection: { _id: 1 } };
	for await (const { _id } of includeDisabled
		? LivechatDepartment.findByUnitIds(monitoredUnitIds, options)
		: LivechatDepartment.findActiveByUnitIds(monitoredUnitIds, options)) {
		departmentIds.add(_id);
	}

	return [...departmentIds];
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
