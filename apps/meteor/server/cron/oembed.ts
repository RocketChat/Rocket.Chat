import { cronJobs } from '@rocket.chat/cron';
import { OEmbedCache } from '@rocket.chat/models';

import { settings } from '../settings';

export const executeClearOEmbedCache = async () => {
	const date = new Date();
	const expirationDays = settings.get<number>('API_EmbedCacheExpirationDays');
	date.setDate(date.getDate() - expirationDays);
	return OEmbedCache.removeBeforeDate(date);
};

export async function oembedCron(): Promise<void> {
	return cronJobs.add('Cleanup OEmbed cache', '24 2 * * *', async () => executeClearOEmbedCache());
}
