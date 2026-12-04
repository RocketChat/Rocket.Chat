import { Abac } from '@rocket.chat/core-services';
import { License } from '@rocket.chat/license';

import { getMessageReader } from '../../../../server/hooks/messages/messageReader';
import { settings } from '../../../../server/settings/cached';

getMessageReader.patch(async (next, userId) => {
	if (!License.hasModule('abac') || !settings.get<boolean>('ABAC_Security_Labels_In_Use')) {
		return next(userId);
	}
	return (userId && (await Abac.getReaderAccess(userId))) || [];
});
