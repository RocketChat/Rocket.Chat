import { cronJobs } from '@rocket.chat/cron';
import { getDb } from '@rocket.chat/models';

export const startCron = async () => {
	return cronJobs.start(getDb());
};
