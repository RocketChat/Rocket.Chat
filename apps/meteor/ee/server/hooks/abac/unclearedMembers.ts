import { Abac } from '@rocket.chat/core-services';
import { License } from '@rocket.chat/license';
import { Subscriptions } from '@rocket.chat/models';

import { getUnclearedMemberIds } from '../../../../server/hooks/messages/unclearedMembers';

getUnclearedMemberIds.patch(async (next, message) => {
	if (!message.securityLabel || !License.hasModule('abac')) {
		return next(message);
	}
	const memberIds = (
		await Subscriptions.findByRoomIdAndNotUserId(message.rid, message.u._id, { projection: { 'u._id': 1 } }).toArray()
	).map(({ u }) => u._id);
	const cleared = new Set((await Abac.decideLabelAccess(memberIds, message.securityLabel)).permit);
	return memberIds.filter((id) => !cleared.has(id));
});
