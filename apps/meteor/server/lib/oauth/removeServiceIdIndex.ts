import { Users } from '@rocket.chat/models';
import { MongoServerError } from 'mongodb';

import { logger } from './logger';

const isIndexNotFound = (err: unknown): boolean => err instanceof MongoServerError && err.codeName === 'IndexNotFound';

export const removeServiceIdIndex = async (serviceName: string): Promise<void> => {
	try {
		await Users.dropServiceIdIndex(serviceName);
	} catch (err) {
		if (isIndexNotFound(err)) {
			return;
		}

		logger.error({ msg: 'Failed to drop the service id index of a removed login service', serviceName, err });
	}
};
