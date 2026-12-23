import type { IRoom } from '@rocket.chat/core-typings';
import { MessageFooterCallout, MessageFooterCalloutAction, MessageFooterCalloutContent } from '@rocket.chat/ui-composer';
import { useConnectionStatus, useUserId } from '@rocket.chat/ui-contexts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useStoredItem } from '../../../../hooks/useStoredItem';
import type { ChatAPI } from '../../../../lib/chats/ChatAPI';
import { getMatrixNotice, setMatrixNotice, useMatrixNotice } from '../../../../lib/chats/matrixSendWait';
import { resolveMatrixRoom } from '../../../../lib/e2ee/matrix/MatrixClient';
import { watchPeerChanges } from '../../../../lib/e2ee/matrix/MatrixPeerChanges';
import { STORAGE_KEYS } from '../../../../lib/sdk/storage';
import { useRoomEncryption } from '../../Header/icons/useRoomEncryption';
import useVerifyMatrixPeer from '../../hooks/useUserInfoActions/actions/useVerifyMatrixPeer';
import type { ComposerMessageProps } from '../ComposerMessage';

function useChangedMember(room: IRoom, encrypted: boolean) {
	const device = useStoredItem(STORAGE_KEYS.MATRIX_DEVICE);
	const [changed, setChanged] = useState<{ device: string; users: string[] }>();
	useEffect(() => {
		if (encrypted && device) return watchPeerChanges(device, (users) => setChanged({ device, users }));
	}, [device, encrypted]);
	const users = encrypted && changed?.device === device ? changed?.users : undefined;
	// Never surface an unrelated contact in this room or query the directory on each sync.
	const members = useQuery({
		queryKey: ['matrix-changed-member', device, room._id, room.federation?.mrid, room.usersCount, users],
		enabled: Boolean(users?.length),
		queryFn: async () => {
			const context = await resolveMatrixRoom(room, 'readInfo');
			if (!context || users?.includes(context.userId)) return null;
			return context.peers.find((peer) => users?.includes(peer)) ?? null;
		},
		retry: false,
		gcTime: 0,
	});
	return members.isSuccess ? members.data : undefined;
}

type MatrixComposerNoticeProps = {
	chat: ChatAPI;
	room: IRoom;
	children: (sendState: ComposerMessageProps['sendState']) => ReactNode;
};

const MatrixComposerNotice = ({ chat, room, children }: MatrixComposerNoticeProps) => {
	const { t } = useTranslation();
	const uid = useUserId();
	const client = useQueryClient();
	const { connected, reconnect } = useConnectionStatus();
	const mode = useRoomEncryption(room);
	const notice = useMatrixNotice(chat);
	const peer = useChangedMember(room, mode === 'matrix');
	const verify = useVerifyMatrixPeer();
	const check = useMutation({
		mutationFn: async () => {
			if (notice?.type === 'edit') return notice.check();
			if (!connected) {
				reconnect();
				return false;
			}
			const result = await resolveMatrixRoom(room, 'readInfo');
			client.setQueryData(['room-encryption', uid, room._id, room.federation?.mrid], Boolean(result));
			if (notice && getMatrixNotice(chat) === notice) setMatrixNotice(chat);
			return true;
		},
		retry: false,
		networkMode: 'always',
	});
	const { reset } = check;
	useEffect(() => {
		reset();
		if (!notice) return;
		const input = chat.composer?.composerRef.current;
		const clear = () => {
			if (getMatrixNotice(chat) === notice) setMatrixNotice(chat);
		};
		const stop = chat.subscribeToComposer(clear);
		const editing = chat.composer?.editing.subscribe(clear);
		input?.addEventListener('input', clear);
		return () => {
			stop();
			editing?.();
			input?.removeEventListener('input', clear);
		};
	}, [chat, notice, reset]);

	const edit = notice?.type === 'edit';
	const failedCheck = check.isError || check.data === false;
	const review = () => {
		if (notice !== getMatrixNotice(chat)) return;
		setMatrixNotice(chat);
		chat.composer?.composerRef.current?.focus();
	};
	const content = () => {
		if (peer) {
			return (
				<MessageFooterCallout role='alert' variant='error'>
					<MessageFooterCalloutContent>{t('Federation_Matrix_Peer_changed', { peer })}</MessageFooterCalloutContent>
					<MessageFooterCalloutAction onPress={() => verify(room, peer)}>{t('Federation_Matrix_Verify_again')}</MessageFooterCalloutAction>
				</MessageFooterCallout>
			);
		}
		if (mode === 'checking') {
			return (
				<MessageFooterCallout role='status'>
					<MessageFooterCalloutContent>{t('Federation_Matrix_Checking_room')}</MessageFooterCalloutContent>
				</MessageFooterCallout>
			);
		}
		if (notice?.type === 'stopped') {
			const reason = () => {
				if (notice.reason === 'recipients') return t('Federation_Matrix_Send_recipients');
				if (notice.reason === 'timeout') return t('Federation_Matrix_Send_timeout');
				return t('Federation_Matrix_Send_stopped');
			};
			return (
				<MessageFooterCallout role='status'>
					<MessageFooterCalloutContent>{reason()}</MessageFooterCalloutContent>
					<MessageFooterCalloutAction onPress={review}>{t('Federation_Matrix_Review_draft')}</MessageFooterCalloutAction>
				</MessageFooterCallout>
			);
		}
		if (notice?.type === 'posting' || (!notice && mode !== 'unknown')) return null;
		const text = () => {
			if (edit) return failedCheck ? t('Federation_Matrix_Edit_not_confirmed') : t('Federation_Matrix_Edit_uncertain');
			return mode === 'unknown' ? t('Federation_Matrix_Check_failed') : t('Federation_Matrix_Send_failed');
		};
		return (
			<MessageFooterCallout role='status'>
				<MessageFooterCalloutContent>{text()}</MessageFooterCalloutContent>
				{edit && failedCheck && (
					<MessageFooterCalloutAction onPress={review}>{t('Federation_Matrix_Review_draft')}</MessageFooterCalloutAction>
				)}
				<MessageFooterCalloutAction loading={check.isPending} onPress={() => check.mutate()}>
					{edit ? t('Federation_Matrix_Check_delivery') : t('Retry')}
				</MessageFooterCalloutAction>
			</MessageFooterCallout>
		);
	};
	const banner = content();
	const paused = banner || notice?.type === 'posting' ? 'paused' : undefined;
	return (
		<>
			{banner}
			{children(edit ? 'check-edit' : paused)}
		</>
	);
};

export default MatrixComposerNotice;
