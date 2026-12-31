import { useEndpointMutation } from '@rocket.chat/ui-client';

import type { IRoomWithFederationOriginalName } from '../contexts/RoomContext';
import { useRoomRejectInvitationModal } from './useRoomRejectInvitationModal';

export const useRoomInvitation = (room: IRoomWithFederationOriginalName) => {
	const { open: openConfirmationModal } = useRoomRejectInvitationModal(room);
	const replyInvite = useEndpointMutation('POST', '/v1/rooms.invite');

	return {
		...replyInvite,
		acceptInvite: async () => replyInvite.mutate({ roomId: room._id, action: 'accept' }),
		rejectInvite: async () => {
			if (await openConfirmationModal()) replyInvite.mutate({ roomId: room._id, action: 'reject' });
		},
	};
};
