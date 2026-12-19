import { Authorization } from '@rocket.chat/core-services';
import type { IUser, IVideoConference } from '@rocket.chat/core-typings';
import { VideoConferenceStatus } from '@rocket.chat/core-typings';
import { VideoConference as VideoConferenceModel } from '@rocket.chat/models';

export type FederatedCallError = 'error-videoconf-invalid-call' | 'forbidden' | 'error-videoconf-not-federated';

const RUNNING_STATUSES = [VideoConferenceStatus.CALLING, VideoConferenceStatus.STARTED];

/** The running federated LiveKit call `user` may act in, or why they may not. */
export async function loadFederatedCall(callId: string, user: IUser): Promise<{ call: IVideoConference } | { error: FederatedCallError }> {
	const call = await VideoConferenceModel.findOneById(callId);
	if (!call?.rid || call.endedAt || !RUNNING_STATUSES.includes(call.status)) {
		return { error: 'error-videoconf-invalid-call' };
	}

	// Call membership is granted without room access, so the conference rule applies rather than the room's.
	if (!(await Authorization.canAccessConference(call, user._id))) {
		return { error: 'forbidden' };
	}

	if (call.providerName !== 'livekit' || !call.federation) {
		return { error: 'error-videoconf-not-federated' };
	}

	return { call };
}
