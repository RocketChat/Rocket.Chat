import type { ILivechatInquiryRecord } from '@rocket.chat/core-typings';
import { addMinutes } from 'date-fns';

import { afterInquiryQueued } from '../../../../server/lib/omnichannel/hooks';
import { settings } from '../../../../server/settings';
import { OmnichannelQueueInactivityMonitor } from '../../lib/omnichannel/QueueInactivityMonitor';

export const afterInquiryQueuedFunc = async (inquiry: ILivechatInquiryRecord) => {
	const timer = settings.get<number>('Livechat_max_queue_wait_time');
	if (!inquiry?._id || !inquiry?._updatedAt || timer <= 0) {
		return void 0;
	}

	// schedule individual jobs instead of property for close inactivty
	const newQueueTime = addMinutes(inquiry._updatedAt, timer);
	await OmnichannelQueueInactivityMonitor.scheduleInquiry(inquiry._id, newQueueTime);
};

afterInquiryQueued.patch(async (originalFn, inquiry) => {
	await originalFn(inquiry);
	return afterInquiryQueuedFunc(inquiry);
});
