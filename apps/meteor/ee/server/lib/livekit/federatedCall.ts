import { Authorization } from '@rocket.chat/core-services';
import type { IUser, IVideoConference } from '@rocket.chat/core-typings';
import { VideoConferenceStatus } from '@rocket.chat/core-typings';
import { Subscriptions, VideoConference as VideoConferenceModel } from '@rocket.chat/models';

export type FederatedCallError =
	| 'error-videoconf-invalid-call'
	| 'forbidden'
	| 'error-videoconf-not-federated'
	| 'error-videoconf-federation-non-member';

const RUNNING_STATUSES = [VideoConferenceStatus.CALLING, VideoConferenceStatus.STARTED];

/**
 * Whether `uid` may take part in a federated call's MatrixRTC session: only users joined to its room can, so access to
 * the conference is not enough. Invitations do not count.
 */
export const isJoinedToFederatedCallRoom = async ({ rid }: Pick<IVideoConference, 'rid'>, uid: IUser['_id']): Promise<boolean> =>
	(await Subscriptions.countByRoomIdAndUserId(rid, uid)) > 0;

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

	if (!(await isJoinedToFederatedCallRoom(call, user._id))) {
		return { error: 'error-videoconf-federation-non-member' };
	}

	return { call };
}
