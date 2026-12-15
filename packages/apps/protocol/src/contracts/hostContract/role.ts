import type { IRole } from '@rocket.chat/apps-engine/definition/roles';
import { z } from 'zod';

import { request, type } from '../../rpc/contract';

/** A role read answers `undefined` when the app lacks the permission to read roles. */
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
