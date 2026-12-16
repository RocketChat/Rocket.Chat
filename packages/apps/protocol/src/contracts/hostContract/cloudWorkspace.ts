import type { IWorkspaceToken } from '@rocket.chat/apps-engine/definition/cloud/IWorkspaceToken';
import { z } from 'zod';

import { request, type } from '../../rpc/contract';

/** The access of the app to the cloud services that the workspace is registered with. */
export const cloudWorkspace = {
	getWorkspaceToken: request({
		input: z.strictObject({ scope: z.string() }),
		output: type<IWorkspaceToken | undefined>(),
	}),
};
