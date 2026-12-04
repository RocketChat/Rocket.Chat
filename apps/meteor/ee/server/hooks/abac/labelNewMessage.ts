import { Abac } from '@rocket.chat/core-services';
import { License } from '@rocket.chat/license';

import { checkMessageEdit, labelNewMessage } from '../../../../server/hooks/messages/labelNewMessage';

labelNewMessage.patch(async (next, label, rid, sender, quoted) => {
	if (!License.hasModule('abac')) {
		return next(label, rid, sender, quoted);
	}
	return (await Abac.labelMessage({ label, rid, sender: { _id: sender._id, username: sender.username }, quoted })) ?? {};
});

checkMessageEdit.patch(async (next, label, editorId, quoted) => {
	if (!License.hasModule('abac')) {
		return next(label, editorId, quoted);
	}
	return Abac.assertMessageEditAllowed({ label, editorId, quoted });
});
