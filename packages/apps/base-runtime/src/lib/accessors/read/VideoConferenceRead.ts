import type { IVideoConferenceRead } from '@rocket.chat/apps-engine/definition/accessors';
import type { VideoConference } from '@rocket.chat/apps-engine/definition/videoConferences';

import type { HostClient } from '../../host';

export class VideoConferenceRead implements IVideoConferenceRead {
	constructor(private readonly host: HostClient) {}

	public getById(id: string): Promise<VideoConference> {
		return this.host.request('videoConference.getById', { callId: id }) as Promise<VideoConference>;
	}
}
