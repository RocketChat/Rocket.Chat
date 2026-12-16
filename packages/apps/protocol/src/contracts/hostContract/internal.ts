import { z } from 'zod';

import { request, type } from '../../rpc/contract';

/** What the room objects that an app receives read from the host on their own. */
export const internal = {
	getUsernamesOfRoomById: request({
		input: z.strictObject({ roomId: z.string() }),
		output: type<Array<string>>(),
	}),
};
