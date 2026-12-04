import { Abac } from '@rocket.chat/core-services';
import { License } from '@rocket.chat/license';

import { labelNewMessage } from '../../../../server/hooks/messages/labelNewMessage';

labelNewMessage.patch(async (next, label, rid, sender) => {
	if (!License.hasModule('abac')) {
		return next(label, rid, sender);
	}
	return (await Abac.labelMessage({ label, rid, sender: { _id: sender._id, username: sender.username } })) ?? {};
});
