import { useEndpoint, useRouter, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

/**
 * Joins a room on another server by its address and opens it, or opens a room the user already joined; a refused join
 * tells why in a toast (fmn-spiral-6 remote-rooms R1, R3, R5).
 */
export const useRemoteRoomActions = () => {
	const { t } = useTranslation();
	const router = useRouter();
	const dispatchToastMessage = useToastMessageDispatch();
	const queryClient = useQueryClient();
	const joinRoom = useEndpoint('POST', '/v1/xmpp/rooms.join');

	const openRoom = ({ name }: { name: string }) => router.navigate({ name: 'group', params: { name } });

	const join = useMutation({
		mutationFn: (roomJid: string) => joinRoom({ roomJid }),
		onSuccess: (result) => {
			if (!result.alreadyMember) {
				dispatchToastMessage({ type: 'success', message: t('Remote_room_joined') });
			}
			void queryClient.invalidateQueries({ queryKey: ['directory', 'remote-rooms'] });
			openRoom(result);
		},
		onError: (error) => dispatchToastMessage({ type: 'error', message: error }),
	});

	return {
		join: (roomJid: string) => join.mutate(roomJid),
		/** The address whose join is under way, if any */
		joining: join.isPending ? join.variables : undefined,
		openRoom,
	};
};
