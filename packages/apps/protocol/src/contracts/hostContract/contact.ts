import type { ILivechatContact } from '@rocket.chat/apps-engine/definition/livechat';
import { z } from 'zod';

import { request, type } from '../../rpc/contract';

/** The livechat contacts of the workspace. */
export const contact = {
	getById: request({
		input: z.strictObject({ contactId: z.string() }),
		output: type<ILivechatContact | undefined>(),
	}),
	verifyContact: request({
		input: z.strictObject({
			verifyContactChannelParams: z.looseObject({
				contactId: z.string(),
				field: z.string(),
				value: z.string(),
				visitorId: z.string(),
				roomId: z.string(),
			}),
		}),
		output: type<void>(),
	}),
	addContactEmail: request({
		input: z.strictObject({ contactId: z.string(), email: z.string() }),
		output: type<ILivechatContact>(),
	}),
};
