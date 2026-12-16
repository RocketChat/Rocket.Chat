import { z } from 'zod';

import { request, type } from '../../rpc/contract';

/** The environment variables of the server process that an app may read. */
export const environmentalVariable = {
	getValueByName: request({
		input: z.strictObject({ envVarName: z.string() }),
		output: type<string | undefined>(),
	}),
	isReadable: request({
		input: z.strictObject({ envVarName: z.string() }),
		output: type<boolean | undefined>(),
	}),
	isSet: request({
		input: z.strictObject({ envVarName: z.string() }),
		output: type<boolean | undefined>(),
	}),
};
