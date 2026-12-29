import { Users } from '@rocket.chat/models';

import { logger } from './logger';

export const ensureServiceIdIndex = async (serviceName: string): Promise<void> => {
	try {
		await Users.createServiceIdIndex(serviceName);
	} catch (err) {
		logger.error({ msg: 'Failed to create the service id index for a login service', serviceName, err });
	}
};
