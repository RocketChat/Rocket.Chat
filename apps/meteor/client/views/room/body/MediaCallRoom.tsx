import type { IRoom } from '@rocket.chat/core-typings';
import { isDirectMessageRoom } from '@rocket.chat/core-typings';
import type { PeerInfo } from '@rocket.chat/ui-voip';
import {
	MediaCallRoomActivity,
	useMediaCallOpenRoomTracker,
	usePeekMediaSessionState,
	usePeekMediaSessionPeerInfo,
	usePeekMediaSessionHidden,
} from '@rocket.chat/ui-voip';
import type { ReactNode } from 'react';
import { memo } from 'react';

import { useRoom } from '../contexts/RoomContext';

const isMediaCallRoom = (room: IRoom, peerInfo?: PeerInfo) => {
	if (!peerInfo || 'number' in peerInfo) {
		return false;
	}
	if (!isDirectMessageRoom(room)) {
		return false;
	}
	if (room.uids?.length !== 2) {
		return false;
	}

	return room.uids.includes(peerInfo.userId);
};

export type MediaCallRoomProps = {
	children: ReactNode;
};

const MediaCallRoom = ({ children }: MediaCallRoomProps) => {
	const room = useRoom();
	const state = usePeekMediaSessionState();
	const hidden = usePeekMediaSessionHidden();
	const peerInfo = usePeekMediaSessionPeerInfo();

	useMediaCallOpenRoomTracker(room._id);

	if (hidden || state !== 'ongoing' || !isMediaCallRoom(room, peerInfo)) {
		return children;
	}

	return <MediaCallRoomActivity>{children}</MediaCallRoomActivity>;
};

export default memo(MediaCallRoom);
