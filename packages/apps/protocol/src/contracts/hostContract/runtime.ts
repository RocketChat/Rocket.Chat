import { z } from 'zod';

import { notification } from '../../rpc/contract';

export const runtime = {
	ready: notification({ input: z.strictObject({}) }),
	log: notification({ input: z.strictObject({ params: z.array(z.unknown()) }) }),
	unhandledRejection: notification({ input: z.strictObject({ error: z.string() }) }),
	uncaughtException: notification({ input: z.strictObject({ error: z.string() }) }),
};
