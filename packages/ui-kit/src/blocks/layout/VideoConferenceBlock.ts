import * as z from 'zod';

import { layoutBlockishShape } from '../LayoutBlockish.js';

export const VideoConferenceBlockSchema = z.object({
	type: z.literal('video_conf'),
	callId: z.string(),
	...layoutBlockishShape,
});

export type VideoConferenceBlock = z.infer<typeof VideoConferenceBlockSchema>;
