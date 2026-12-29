import type { IRoom, ISubscription } from '@rocket.chat/core-typings';
import { useEmbeddedLayout } from '@rocket.chat/ui-client';
import { useLayoutHiddenActions, usePermission, useUserId, useUserSubscription, useUserSubscriptionByName } from '@rocket.chat/ui-contexts';

import { MEGOLM_ALGORITHM } from '../../../../../../lib/isMatrixEncryptedMessage';

const unavailable = (sub?: ISubscription) => sub?.status || sub?.blocked || sub?.blocker || sub?.archived;

const supportsVerification = (room: IRoom) =>
	room.federated &&
	!room.encrypted &&
	!room.archived &&
	room.federation?.mrid &&
	(!room.federation.encryption || room.federation.encryption.algorithm === MEGOLM_ALGORITHM);

export const isMatrixPeerDm = (room: IRoom, uid: string, peer: string, memberId?: string) =>
	room.t === 'd' &&
	supportsVerification(room) &&
	room.uids?.length === 2 &&
	room.uids.includes(uid) &&
	(memberId ? room.uids.includes(memberId) : room.uids.some((id) => id !== uid)) &&
	(!room.usernames || room.usernames.includes(peer));

export const useMatrixPeerAccess = (room: IRoom | undefined, peer: string, memberId?: string) => {
	const uid = useUserId();
	const { userToolbox } = useLayoutHiddenActions();
	const embedded = useEmbeddedLayout();
	const canView = usePermission('view-d-room');
	const canCreate = usePermission('create-d');
	const source = useUserSubscription(room?._id ?? '');
	const subscription = useUserSubscriptionByName(peer);
	const existing = subscription?.t === 'd' && subscription.name === peer ? subscription : undefined;

	if (
		!uid ||
		uid === memberId ||
		!/^@[^:\s]+:\S+$/.test(peer) ||
		!canView ||
		embedded ||
		userToolbox.includes('openDirectMessage') ||
		userToolbox.includes('verifyUser') ||
		!room ||
		!supportsVerification(room) ||
		unavailable(source) ||
		unavailable(existing)
	)
		return;

	if (room.t === 'd') {
		if (!isMatrixPeerDm(room, uid, peer, memberId) || (existing && existing.rid !== room._id)) return;
		return { uid, rid: room._id };
	}
	if (room.t === 'p' && (existing || canCreate)) return { uid, rid: existing?.rid };
};
