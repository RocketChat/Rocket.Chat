import type { IMessage } from '@rocket.chat/apps-engine/definition/messages';
import { z } from 'zod';

import { request, type } from '../../rpc/contract';

/** The threads of the workspace, as the messages that each holds. */
export const thread = {
	getById: request({
		input: z.strictObject({ messageId: z.string() }),
		output: type<Array<IMessage> | null | undefined>(),
	}),
};
