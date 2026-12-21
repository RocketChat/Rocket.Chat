import { LivechatVisitors, Sessions, Subscriptions, ModerationReports, getCollectionName } from '@rocket.chat/models';

import { db } from '../../database/utils';
import { addMigration } from '../../lib/migrations';

type MongoIndexError = {
	code?: number;
	codeName?: string;
};

const isIndexNotFoundError = (error: unknown): boolean => {
	if (typeof error !== 'object' || error === null) {
		return false;
	}

	const mongoError = error as MongoIndexError;
	return mongoError.code === 27 || mongoError.codeName === 'IndexNotFound';
};

const dropIndex = async (collection: { dropIndex: (indexName: string) => Promise<unknown> }, indexName: string): Promise<void> => {
	try {
		await collection.dropIndex(indexName);
	} catch (error) {
		if (!isIndexNotFoundError(error)) {
			throw error;
		}
	}
};

addMigration({
	version: 343,
	async up() {
		const readReceipts = db.collection(getCollectionName('read_receipts'));

		await Promise.all([
			dropIndex(Sessions.col, 'ip_1_loginAt_-1'),
			dropIndex(LivechatVisitors.col, 'activity_1'),
			dropIndex(Subscriptions.col, 'desktopNotifications_1'),
			dropIndex(Subscriptions.col, 'mobilePushNotifications_1'),
			dropIndex(Subscriptions.col, 'emailNotifications_1'),
			dropIndex(readReceipts, 'roomId_1_userId_1_messageId_1'),
			dropIndex(ModerationReports.col, 'ts_1_reports.ts_1'),
			dropIndex(ModerationReports.col, 'message.u._id_1_ts_1'),
			dropIndex(ModerationReports.col, 'reportedUser._id_1_ts_1'),
			dropIndex(ModerationReports.col, 'message.rid_1_ts_1'),
			dropIndex(ModerationReports.col, 'message._id_1_ts_1'),
			dropIndex(ModerationReports.col, 'userId_1_ts_1'),
		]);
	},
});
