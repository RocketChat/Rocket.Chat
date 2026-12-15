import type { IRole } from '@rocket.chat/apps-engine/definition/roles';
import { z } from 'zod';

import { request, type } from '../../rpc/contract';

/** A read without the permission returns `undefined`, as the bridge does. */
export const role = {
	getOneByIdOrName: request({
		input: z.strictObject({ idOrName: z.string() }),
		output: type<IRole | null | undefined>(),
	}),
	getCustomRoles: request({
		input: z.strictObject({}),
		output: type<IRole[] | undefined>(),
	}),
};
