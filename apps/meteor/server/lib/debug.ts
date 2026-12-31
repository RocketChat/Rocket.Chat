import type { RootMiddleware } from '@rocket.chat/http-router';
import { InstanceStatus } from '@rocket.chat/instance-status';

export const instanceIdHeader: RootMiddleware = async (c, next) => {
	c.env.outgoing.setHeader('X-Instance-ID', InstanceStatus.id());
	return next();
};
