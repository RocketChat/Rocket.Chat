import { Users, isIndexNotFoundMongoError } from '@rocket.chat/models';

import { logger } from './logger';

export const removeServiceIdIndex = async (serviceName: string): Promise<void> => {
	try {
		await Users.dropServiceIdIndex(serviceName);
	} catch (err) {
		if (isIndexNotFoundMongoError(err)) {
			return;
		}

		logger.error({ msg: 'Failed to drop the service id index of a removed login service', serviceName, err });
	}
};
