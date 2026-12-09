import { cronJobs } from '@rocket.chat/cron';
import { getMongoClient } from '@rocket.chat/models';

export const startCron = async () => {
	return cronJobs.start(getMongoClient().db());
};
