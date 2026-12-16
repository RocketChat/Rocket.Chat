import type { IUpload } from '@rocket.chat/apps-engine/definition/uploads';
import type { IUploadDetails } from '@rocket.chat/apps-engine/definition/uploads/IUploadDetails';
import { z } from 'zod';

import { request, shaped, type } from '../../rpc/contract';

const uploadShape = shaped<IUpload>()({ id: z.string() });

const detailsShape = shaped<IUploadDetails>()({ name: z.string(), size: z.number(), rid: z.string() });

/** The file contents arrive as the bytes that the channel carries a Buffer as. */
const buffer = z.custom<Buffer>((value) => value instanceof Uint8Array);

/** The files uploaded to the rooms of the workspace. */
export const upload = {
	getById: request({
		input: z.strictObject({ id: z.string() }),
		output: type<IUpload>(),
	}),
	getBuffer: request({
		// The upload that getBufferById did not find reaches the host as null, as before.
		input: z.strictObject({ upload: uploadShape.nullable() }),
		output: type<Buffer>(),
	}),
	createUpload: request({
		input: z.strictObject({ details: detailsShape, buffer }),
		output: type<IUpload>(),
	}),
};
