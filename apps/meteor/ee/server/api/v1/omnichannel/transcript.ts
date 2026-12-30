import type { IOmnichannelRoom } from '@rocket.chat/core-typings';
import { LivechatRooms } from '@rocket.chat/models';
import {
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
	validateSuccessResponse,
} from '@rocket.chat/rest-typings';
import * as z from 'zod';

import { API } from '../../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../../server/api/ApiClass';
import { documentedParameters } from '../../../../../server/api/lib/documentedParameters';
import { canAccessRoomAsync } from '../../../../../server/lib/authorization/canAccessRoom';
import { requestPdfTranscript } from '../../../lib/omnichannel/requestPdfTranscript';

const omnichannelTranscriptEndpoints = API.v1.post(
	'omnichannel/:rid/request-transcript',
	{
		summary: 'Request PDF Transcript',
		tags: ['Omnichannel Transcript'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

<a href="https://docs.rocket.chat/docs/omnichannel-conversations#conversation-transcript" target="_blank">Request a PDF transcript</a> for an Omnichannel conversation. The conversation must be closed before it can be exported.

Permission required: \`request-pdf-transcript\`.
Omnichannel <a href="https://docs.rocket.chat/docs/managers" target="_blank">managers</a> and <a href="https://docs.rocket.chat/docs/agents" target="_blank">agents</a> have this permission by default.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|6.0.0            | Added       |`,
		params: documentedParameters({ rid: z.string().describe('The room ID.') }),
		authRequired: true,
		permissionsRequired: ['request-pdf-transcript'],
		license: ['livechat-enterprise'],
		response: {
			200: validateSuccessResponse,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const room = await LivechatRooms.findOneById<Pick<IOmnichannelRoom, '_id' | 'open' | 'v' | 't' | 'pdfTranscriptFileId'>>(
			this.urlParams.rid,
			{
				projection: { _id: 1, open: 1, v: 1, t: 1, pdfTranscriptFileId: 1 },
			},
		);
		if (!room) {
			throw new Error('error-invalid-room');
		}

		if (!(await canAccessRoomAsync(room, { _id: this.userId }))) {
			throw new Error('error-not-allowed');
		}

		// Flow is as follows:
		// 1. On Test Mode, call Transcript.workOnPdf directly
		// 2. On Normal Mode, call QueueWorker.queueWork to queue the work
		// 3. OmnichannelTranscript.workOnPdf will be called by the worker to generate the transcript
		// 4. We be happy :)
		await requestPdfTranscript(room, this.userId);

		return API.v1.success();
	},
);

type OmnichannelTranscriptEndpoints = ExtractRoutesFromAPI<typeof omnichannelTranscriptEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends OmnichannelTranscriptEndpoints {}
}
