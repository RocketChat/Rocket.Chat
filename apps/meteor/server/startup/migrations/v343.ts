import { LivechatVisitors, Sessions, Subscriptions, ModerationReports, getCollectionName } from '@rocket.chat/models';

import { db } from '../../database/utils';
import { addMigration } from '../../lib/migrations';

addMigration({
	version: 343,
	async up() {
		const readReceipts = db.collection(getCollectionName('read_receipts'));

		const result = await Promise.allSettled([
			Sessions.dropIndex('ip_1_loginAt_-1'),
			LivechatVisitors.dropIndex('activity_1'),
			Subscriptions.dropIndex('desktopNotifications_1'),
			Subscriptions.dropIndex('mobilePushNotifications_1'),
			Subscriptions.dropIndex('emailNotifications_1'),
			readReceipts.dropIndex('roomId_1_userId_1_messageId_1'),
			ModerationReports.dropIndex('ts_1_reports.ts_1'),
			ModerationReports.dropIndex('message.u._id_1_ts_1'),
			ModerationReports.dropIndex('reportedUser._id_1_ts_1'),
			ModerationReports.dropIndex('message.rid_1_ts_1'),
			ModerationReports.dropIndex('message._id_1_ts_1'),
			ModerationReports.dropIndex('userId_1_ts_1'),
		]);

		result.forEach((result) => {
			if (result.status === 'rejected') {
				const error = result.reason;
				if (error?.code === 27 || error?.codeName === 'IndexNotFound') {
					return;
				}
				console.warn('Error dropping index', result.reason);
			}
		});
	},
});
