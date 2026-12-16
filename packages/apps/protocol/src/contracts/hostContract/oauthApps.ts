import type { IOAuthApp, IOAuthAppParams } from '@rocket.chat/apps-engine/definition/accessors/IOAuthApp';
import { z } from 'zod';

import { request, shaped, type } from '../../rpc/contract';

const oAuthAppShape = shaped<IOAuthAppParams>()({ name: z.string(), redirectUri: z.string() });

/** The OAuth apps that an app owns. The host keeps them apart by the app id of the connection. */
export const oauthApps = {
	create: request({
		input: z.strictObject({ oAuthApp: oAuthAppShape }),
		output: type<string | null | undefined>(),
	}),
	getById: request({
		input: z.strictObject({ id: z.string() }),
		output: type<IOAuthApp | null | undefined>(),
	}),
	getByName: request({
		input: z.strictObject({ name: z.string() }),
		output: type<Array<IOAuthApp | null> | undefined>(),
	}),
	update: request({
		input: z.strictObject({ oAuthApp: oAuthAppShape, id: z.string() }),
		output: type<void>(),
	}),
	delete: request({
		input: z.strictObject({ id: z.string() }),
		output: type<void>(),
	}),
};
