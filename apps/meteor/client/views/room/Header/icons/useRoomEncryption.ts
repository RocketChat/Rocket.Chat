import type { IRoom } from '@rocket.chat/core-typings';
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
	// The room projection can arrive before Matrix's encryption event.
	const check = useQuery({
		queryKey: ['room-encryption', uid, room?._id, mrid],
		queryFn:
			matrixRoom && mrid && !marker && !room.encrypted
				? async () => {
						// Keep the web-only Matrix SDK out of the shared room toolbar until a room needs it.
						const { resolveMatrixRoom } = await import('../../../../lib/e2ee/matrix/MatrixClient');
						return Boolean(await resolveMatrixRoom(room));
					}
				: skipToken,
		staleTime: ({ state }) => (state.data ? Infinity : 0),
		gcTime: 0,
		retry: false,
	});

	if (!room) return 'clear';
	if (room.encrypted) return room.federated || marker ? 'unknown' : 'native';
	if (marker) return matrixRoom && mrid && marker.algorithm === MEGOLM_ALGORITHM ? 'matrix' : 'unknown';
	if (!matrixRoom) return 'clear';
	if (!mrid) return 'unknown';
	// A temporary disconnect cannot turn off confirmed Matrix encryption.
	if (check.data) return 'matrix';
	if (check.isError || check.isPaused) return 'unknown';
	return check.isPending ? 'checking' : 'clear';
};
