import { useEndpoint, useRouter, useSetModal, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { getErrorMessage } from '../../../../../lib/errorHandling';
import RemoteRoomPasswordModal from '../rooms/RemoteRoomPasswordModal';

type JoinRequest = { roomJid: string; password?: string };
type JoinResult = { rid: string; name: string; alreadyMember: boolean };

/** The refusals answered by asking for the room's password (fmn-spiral-6 remote-rooms R10) */
const PASSWORD_REFUSALS = ['error-xmpp-remote-password-required', 'error-xmpp-remote-wrong-password'];

const refusalOf = (error: unknown): string | undefined =>
	typeof error === 'object' && error !== null && 'error' in error && typeof error.error === 'string' ? error.error : undefined;

/**
 * Joins a room on another server by its address and opens it, or opens a room the user already joined; a room that wants a
 * password has it asked for in a modal, and any other refused join tells why in a toast (fmn-spiral-6 remote-rooms R1, R3,
 * R5, R10).
 */
export const useRemoteRoomActions = () => {
	const { t } = useTranslation();
	const router = useRouter();
	const setModal = useSetModal();
	const dispatchToastMessage = useToastMessageDispatch();
	const queryClient = useQueryClient();
	const joinRoom = useEndpoint('POST', '/v1/xmpp/rooms.join');

	const openRoom = ({ name }: { name: string }) => router.navigate({ name: 'group', params: { name } });

	const joined = (result: JoinResult) => {
		if (!result.alreadyMember) {
			dispatchToastMessage({ type: 'success', message: t('Remote_room_joined') });
		}
		void queryClient.invalidateQueries({ queryKey: ['directory', 'remote-rooms'] });
		openRoom(result);
	};

	const askPassword = (roomJid: string, roomName?: string) => {
		const close = () => setModal(null);
		setModal(
			<RemoteRoomPasswordModal
				roomName={roomName || roomJid}
				onClose={close}
				onJoin={async (password) => {
					let result: JoinResult;
					try {
						result = await joinRoom({ roomJid, password });
					} catch (error) {
						const refusal = refusalOf(error);
						throw new Error(refusal ? t(refusal) : getErrorMessage(error, t('Something_went_wrong')), { cause: error });
					}
					close();
					joined(result);
				}}
			/>,
		);
	};

	const join = useMutation({
		mutationFn: ({ roomJid, password }: JoinRequest) => joinRoom({ roomJid, ...(password && { password }) }),
		onSuccess: joined,
		onError: (error, { roomJid }) => {
			const refusal = refusalOf(error);
			if (refusal && PASSWORD_REFUSALS.includes(refusal)) {
				askPassword(roomJid);
				return;
			}
			dispatchToastMessage({ type: 'error', message: error });
		},
	});

	return {
		/** Joins the room; one known to want a password has it asked for first */
		join: (roomJid: string, { passwordProtected, roomName }: { passwordProtected?: boolean; roomName?: string } = {}) => {
			if (passwordProtected) {
				askPassword(roomJid, roomName);
				return;
			}
			join.mutate({ roomJid });
		},
		/** The address whose join is under way, if any */
		joining: join.isPending ? join.variables?.roomJid : undefined,
		openRoom,
	};
};
