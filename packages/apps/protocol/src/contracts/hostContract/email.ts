import type { IEmail } from '@rocket.chat/apps-engine/definition/email';
import { z } from 'zod';

import { request, shaped, type } from '../../rpc/contract';

export const email = {
	sendEmail: request({
		input: z.strictObject({
			email: shaped<IEmail>()({
				to: z.union([z.string(), z.array(z.string())]),
				subject: z.string(),
			}),
		}),
		output: type<void>(),
	}),
};
