import type { IRoom } from '@rocket.chat/core-typings';
import { resolveMatrixRoom } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { isPrivateMatrixRoom } from '@rocket.chat/e2ee-matrix/MatrixRoom';
import { wasMatrixEncrypted } from '@rocket.chat/e2ee-matrix/MatrixRoomRequest';
import { useUserId } from '@rocket.chat/ui-contexts';
import { skipToken, useQuery } from '@tanstack/react-query';

import { MEGOLM_ALGORITHM } from '../../../../../lib/isMatrixEncryptedMessage';

export type RoomEncryption = 'matrix' | 'native' | 'clear' | 'unknown' | 'checking';

const supportsMatrixEncryption = (room: IRoom) => {
	if (!room.federated) return false;
	if (room.t === 'd' && (room.uids?.length ?? room.usersCount) > 2) return false;
	return room.t === 'd' || room.t === 'p';
};

export const useRoomEncryption = (room?: IRoom): RoomEncryption => {
	const uid = useUserId();
	const marker = room?.federation?.encryption;
	const mrid = room?.federation?.mrid;
	const matrixRoom = room && supportsMatrixEncryption(room);
	const checked = room && isPrivateMatrixRoom(room);
	// The room projection can arrive before Matrix's encryption event.
	const check = useQuery({
		queryKey: ['room-encryption', uid, room?._id, mrid],
		queryFn: checked && mrid && !marker && !room.encrypted ? async () => Boolean(await resolveMatrixRoom(room)) : skipToken,
		staleTime: ({ state }) => (state.data ? Infinity : 0),
		gcTime: 0,
		retry: false,
	});

	if (!room) return 'clear';
	if (room.encrypted) return room.federated || marker ? 'unknown' : 'native';
	if (marker) return matrixRoom && mrid && marker.algorithm === MEGOLM_ALGORITHM ? 'matrix' : 'unknown';
	if (!checked) return wasMatrixEncrypted(room._id) ? 'unknown' : 'clear';
	if (!mrid) return 'unknown';
	// A temporary disconnect cannot turn off confirmed Matrix encryption.
	if (check.data) return matrixRoom ? 'matrix' : 'unknown';
	if (check.isError || check.isPaused) return 'unknown';
	return check.isPending ? 'checking' : 'clear';
};
