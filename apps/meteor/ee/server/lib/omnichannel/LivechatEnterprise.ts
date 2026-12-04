import { ClientSafeError } from '@rocket.chat/core-services';
import type { IOmnichannelBusinessUnit, IOmnichannelServiceLevelAgreements, IUser, ILivechatTag } from '@rocket.chat/core-typings';
import {
	Users,
	OmnichannelServiceLevelAgreements,
	LivechatTag,
	LivechatUnitMonitors,
	LivechatUnit,
	LivechatDepartment,
	LivechatRooms,
} from '@rocket.chat/models';
import { getUnitsFromUser } from '@rocket.chat/omni-core-ee';

import { updateSLAInquiries } from './Helper';
import { removeSLAFromRooms } from './SlaHelper';
import { callbacks } from '../../../../server/lib/callbacks';
import { addUserRolesAsync } from '../../../../server/lib/roles/addUserRoles';
import { removeUserFromRolesAsync } from '../../../../server/lib/roles/removeUserFromRoles';

async function linkUnitMonitorsAndDepartments(
	unitId: IOmnichannelBusinessUnit['_id'],
	ancestors: string[],
	monitors: { monitorId: string; username: string }[],
	departments: { departmentId: string }[],
) {
	const savedMonitors = await LivechatUnitMonitors.findByUnitId(unitId)
		.map(({ monitorId }) => monitorId)
		.toArray();
	const monitorsToSave = monitors.map(({ monitorId }) => monitorId);

	for (const monitorId of savedMonitors) {
		if (!monitorsToSave.includes(monitorId)) {
			await LivechatUnitMonitors.removeByUnitIdAndMonitorId(unitId, monitorId);
		}
	}

	for (const { monitorId, username } of monitors) {
		await LivechatUnitMonitors.saveMonitor({ monitorId, unitId, username });
	}

	const savedDepartments = await LivechatDepartment.findByParentId(unitId, { projection: { _id: 1 } })
		.map(({ _id }) => _id)
		.toArray();
	const departmentsToSave = departments.map(({ departmentId }) => departmentId);

	for (const departmentId of savedDepartments) {
		if (!departmentsToSave.includes(departmentId)) {
			await LivechatDepartment.removeDepartmentFromUnit(departmentId);
		}
	}

	const unitAncestors = [unitId, ...ancestors];
	for (const departmentId of departmentsToSave) {
		await LivechatDepartment.addDepartmentToUnit(departmentId, unitId, unitAncestors);
	}

	await LivechatRooms.associateRoomsWithDepartmentToUnit(departmentsToSave, unitId);
}

export const LivechatEnterprise = {
	async addMonitor(username: string) {
		const user = await Users.findOneByUsername<Pick<IUser, '_id' | 'username' | 'roles'>>(username, {
			projection: { _id: 1, username: 1, roles: 1 },
		});

		if (!user) {
			throw new ClientSafeError('error-invalid-user', 'Invalid user', {
				method: 'livechat:addMonitor',
			});
		}

		if (!(await addUserRolesAsync(user._id, ['livechat-monitor']))) {
			throw new ClientSafeError('error-adding-monitor-role', 'Error adding monitor role', {
				method: 'livechat:addMonitor',
			});
		}

		return user;
	},

	async removeMonitor(username: string) {
		const user = await Users.findOneByUsername<Pick<IUser, '_id'>>(username, {
			projection: { _id: 1 },
		});

		if (!user) {
			throw new ClientSafeError('error-invalid-user', 'Invalid user', {
				method: 'livechat:removeMonitor',
			});
		}

		if (!(await removeUserFromRolesAsync(user._id, ['livechat-monitor']))) {
			return false;
		}

		// remove this monitor from any unit it is assigned to
		await LivechatUnitMonitors.removeByMonitorId(user._id);

		return true;
	},

	async removeUnit(_id: string, userId: string) {
		const unitsFromUser = await getUnitsFromUser(userId);

		const result = await LivechatUnit.removeByIdAndUnit(_id, unitsFromUser);
		if (!result.deletedCount) {
			throw new ClientSafeError('unit-not-found', 'Unit not found', { method: 'livechat:removeUnit' });
		}

		await LivechatUnitMonitors.removeByUnitId(_id);
		await LivechatUnit.removeParentAndAncestorById(_id);
		await LivechatRooms.removeUnitAssociationFromRooms(_id);

		return result;
	},

	async saveUnit(
		_id: string | null,
		unitData: Omit<IOmnichannelBusinessUnit, '_id'>,
		unitMonitors: { monitorId: string; username: string }[],
		unitDepartments: { departmentId: string }[],
		userId: string,
	) {
		let ancestors: string[] = [];
		if (_id) {
			const unitsFromUser = await getUnitsFromUser(userId);
			const unit = await LivechatUnit.findOneById<Pick<IOmnichannelBusinessUnit, '_id' | 'ancestors'>>(
				_id,
				{
					projection: { _id: 1, ancestors: 1 },
				},
				{ unitsFromUser },
			);
			if (!unit) {
				throw new ClientSafeError('error-unit-not-found', 'Unit not found', {
					method: 'livechat:saveUnit',
				});
			}

			ancestors = unit.ancestors || [];
		}

		const validUserMonitors = await Users.findUsersInRolesWithQuery(
			'livechat-monitor',
			{ _id: { $in: unitMonitors.map(({ monitorId }) => monitorId) } },
			{ projection: { _id: 1, username: 1 } },
		).toArray();

		const monitors = validUserMonitors.flatMap(({ _id: monitorId, username }) => (username ? [{ monitorId, username }] : []));

		const unit = await LivechatUnit.createOrUpdateUnit(_id, unitData, monitors, unitDepartments);

		await linkUnitMonitorsAndDepartments(unit._id, ancestors, monitors, unitDepartments);

		return unit;
	},

	async removeTag(_id: string) {
		const tag = await LivechatTag.findOneById<Pick<ILivechatTag, '_id' | 'name'>>(_id, { projection: { _id: 1, name: 1 } });

		if (!tag) {
			throw new ClientSafeError('tag-not-found', 'Tag not found', { method: 'livechat:removeTag' });
		}

		await callbacks.run('livechat.afterTagRemoved', tag);
		return LivechatTag.removeById(_id);
	},

	async saveTag(_id: string | undefined, tagData: { name: string; description?: string }, tagDepartments: string[] | undefined) {
		return LivechatTag.createOrUpdateTag(_id, tagData, tagDepartments);
	},

	async saveSLA(
		_id: string | null,
		slaData: Pick<IOmnichannelServiceLevelAgreements, 'name' | 'description' | 'dueTimeInMinutes'>,
		executedBy: string,
	) {
		const oldSLA =
			_id &&
			(await OmnichannelServiceLevelAgreements.findOneById<Pick<IOmnichannelServiceLevelAgreements, 'dueTimeInMinutes'>>(_id, {
				projection: { dueTimeInMinutes: 1 },
			}));
		const exists = await OmnichannelServiceLevelAgreements.findDuplicate(_id, slaData.name, slaData.dueTimeInMinutes);
		if (exists) {
			throw new Error('error-duplicated-sla');
		}

		const sla = await OmnichannelServiceLevelAgreements.createOrUpdatePriority(slaData, _id);
		if (!oldSLA) {
			return sla;
		}

		const { dueTimeInMinutes: oldDueTimeInMinutes } = oldSLA;
		const { dueTimeInMinutes } = sla;

		if (oldDueTimeInMinutes !== dueTimeInMinutes) {
			await updateSLAInquiries(executedBy, sla);
		}

		return sla;
	},

	async removeSLA(executedBy: string, _id: string) {
		const removedResult = await OmnichannelServiceLevelAgreements.removeById(_id);
		if (removedResult?.deletedCount !== 1) {
			throw new Error(`SLA with id ${_id} not found`);
		}

		await removeSLAFromRooms(_id, executedBy);
	},
};
