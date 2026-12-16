import type { AppVideoConference, VideoConference } from '@rocket.chat/apps-engine/definition/videoConferences';
import { z } from 'zod';

import { request, shaped, type } from '../../rpc/contract';

const newCall = shaped<AppVideoConference>()({ rid: z.string(), providerName: z.string(), createdBy: z.string() });

const call = shaped<VideoConference>()({ _id: z.string() });

/** The video conferences of the workspace. */
export const videoConference = {
	getById: request({
		input: z.strictObject({ callId: z.string() }),
		output: type<VideoConference | undefined>(),
	}),
	create: request({
		input: z.strictObject({ call: newCall }),
		output: type<string | undefined>(),
	}),
	update: request({
		input: z.strictObject({ call }),
		output: type<void>(),
	}),
};
