import type { IRoom } from '@rocket.chat/core-typings';
import {
	Button,
	Callout,
	Modal,
	ModalClose,
	ModalContent,
	ModalFooter,
	ModalFooterControllers,
	ModalHeader,
	ModalTitle,
	Text,
} from '@rocket.chat/fuselage';
import { useRouter, useUserId } from '@rocket.chat/ui-contexts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId } from 'react';
import { useTranslation } from 'react-i18next';

import { resolveMatrixRoom } from '../../../../../lib/e2ee/matrix/MatrixClient';
import { matrixFailure } from '../../../../../lib/e2ee/matrix/MatrixFailures';
import MatrixVerificationEvent from '../../../../account/security/MatrixVerificationEvent';
import { MatrixMemberUnavailable, useVerificationDm } from './useVerificationDm';

export type VerifyUserModalProps = {
	room: IRoom;
	memberId?: string;
	peer: string;
	onClose: () => void;
};

const getErrorLabel = (error: unknown) => {
	if (error instanceof MatrixMemberUnavailable) return 'Federation_Matrix_Verify_member_unavailable';
	switch (matrixFailure(error)) {
		case 'unsigned':
			return 'Federation_Matrix_Device_unsigned';
		case 'revoked':
			return 'Federation_Matrix_Device_revoked';
		case 'recovery':
			return 'Federation_Matrix_Device_pending';
		default:
			return 'Federation_Matrix_Verify_dm_unavailable';
	}
};

const VerifyUserModal = ({ room, memberId, peer, onClose }: VerifyUserModalProps) => {
	const { t } = useTranslation();
	const id = useId();
	const uid = useUserId();
	const router = useRouter();
	const client = useQueryClient();
	const { dm, invite, inviting, error, retry } = useVerificationDm(room, peer, memberId);
	const membership = useQuery({
		queryKey: ['matrix-verification-membership', uid, dm?.room._id, dm?.room.federation?.mrid, dm?.userId, peer],
		enabled: !!dm,
		queryFn: async () => {
			if (!dm) throw new Error('Missing Matrix DM');
			const context = await resolveMatrixRoom(dm.room, 'readInfo');
			if (!context || context.userId === peer || (dm.userId && context.userId !== dm.userId))
				throw new Error('Unexpected Matrix direct room');
			// Only joined members appear here. Never substitute another identity for an invitee.
			if (context.peers.length === 1) return { joined: false, userId: context.userId };
			if (context.peers.length !== 2 || !context.peers.includes(peer)) throw new Error('Unexpected Matrix peer');
			return { joined: true, userId: context.userId };
		},
		refetchInterval: ({ state }) => (state.status === 'success' && state.data?.joined === false ? 2000 : false),
		staleTime: Infinity,
		gcTime: 0,
		retry: false,
	});
	const destination = membership.isSuccess && room.t === 'p' ? dm?.room._id : undefined;
	useEffect(() => {
		if (destination) router.navigate({ name: 'direct', params: { rid: destination } });
	}, [destination, router]);

	const refreshTrust = () => void client.invalidateQueries({ queryKey: ['matrix-room-devices', uid] });
	const failed = error ?? membership.error;
	const refresh = membership.isError ? membership.refetch : retry;
	if (dm && !failed && membership.isSuccess && membership.data.joined) {
		return (
			<MatrixVerificationEvent
				key={JSON.stringify([dm.room._id, dm.room.federation?.mrid, membership.data.userId, peer])}
				userId={membership.data.userId}
				room={dm.room}
				peer={peer}
				onTrustChange={refreshTrust}
				onClose={onClose}
			/>
		);
	}
	return (
		<Modal aria-labelledby={id}>
			<ModalHeader>
				<ModalTitle id={id}>
					{invite ? t('Federation_Matrix_Verify_invite_title', { peer }) : t('Federation_Matrix_Verify_user')}
				</ModalTitle>
				<ModalClose title={t('Close')} aria-label={t('Close')} onPress={onClose} disabled={inviting} />
			</ModalHeader>
			<ModalContent>
				{invite && <Text>{t('Federation_Matrix_Verify_invite_description', { peer })}</Text>}
				{!invite && !failed && membership.isPending && <Text role='status'>{t('Loading')}</Text>}
				{failed && (
					<Callout type='danger'>
						{t(getErrorLabel(failed), { peer })}
						{refresh && <Button onPress={() => void refresh()}>{t('Retry')}</Button>}
					</Callout>
				)}
				{membership.isSuccess && !membership.data.joined && (
					<Text role='status'>{t('Federation_Matrix_Verify_waiting_join', { peer })}</Text>
				)}
			</ModalContent>
			<ModalFooter>
				<ModalFooterControllers wrap>
					<Button disabled={inviting} onPress={onClose}>
						{invite ? t('Cancel') : t('Close')}
					</Button>
					{invite && (
						<Button disabled={inviting} variant='primary' onPress={() => invite()}>
							{t('Federation_Matrix_Verify_invite_action')}
						</Button>
					)}
				</ModalFooterControllers>
			</ModalFooter>
		</Modal>
	);
};

export default VerifyUserModal;
