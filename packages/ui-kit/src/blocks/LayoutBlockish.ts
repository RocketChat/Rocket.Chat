import * as z from 'zod';

export const layoutBlockishShape = {
	appId: z.string().optional(),
	blockId: z.string().optional(),
};
