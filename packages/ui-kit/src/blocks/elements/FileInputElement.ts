import * as z from 'zod';

import { actionableShape } from '../Actionable.js';

/** Lets the user attach files; the value is the list of the uploaded file IDs. */
export const FileInputElementSchema = z
	.object({
		type: z.literal('file_input'),
		/** Accepted extensions, without the dot (`pdf`, `png`). Any file is accepted when omitted. */
		filetypes: z
			.array(z.string())
			.optional()
			.describe('Accepted extensions, without the dot (`pdf`, `png`). Any file is accepted when omitted.'),
		/** Defaults to 10. */
		max_files: z.number().optional().describe('Defaults to 10.'),
		...actionableShape,
	})
	.describe('Lets the user attach files; the value is the list of the uploaded file IDs.');

export type FileInputElement = z.infer<typeof FileInputElementSchema>;
