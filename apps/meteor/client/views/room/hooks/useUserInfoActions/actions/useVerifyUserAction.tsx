import type { IRoom, IUser } from '@rocket.chat/core-typings';
import { useUserCard, useUserRoom } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { matrixPersonTrust, useMatrixRoomStatus } from '../../../Header/icons/useMatrixRoomStatus';
import { useRoomEncryptionDetails } from '../../../Header/icons/useRoomEncryptionDetails';
import type { UserInfoAction } from '../useUserInfoActions';
import { useMatrixPeerAccess } from './useMatrixPeerAccess';
import useVerifyMatrixPeer from './useVerifyMatrixPeer';

type MemberActions = { matrixIdentity?: string; verifyUser?: UserInfoAction; encryptionDetails?: UserInfoAction };

export const useVerifyUserAction = (
	user: Pick<IUser, '_id' | 'username' | 'federated'>,
	rid: IRoom['_id'],
	joined: boolean,
): MemberActions => {
	const { t } = useTranslation();
	const room = useUserRoom(rid);
	const { username: peer, _id: memberId } = user;
	const access = useMatrixPeerAccess(room, peer ?? '', memberId);
	const verify = useVerifyMatrixPeer();

	const { closeUserCard } = useUserCard();
	const eligible = joined && memberId && user.federated && peer && access ? room : undefined;
	const { mode, open } = useRoomEncryptionDetails(eligible);
	const { directory, checking, current } = useMatrixRoomStatus(mode === 'matrix' ? eligible : undefined);
	if (mode !== 'matrix' || !eligible || !peer) return {};

	const showDetails = () => {
		closeUserCard();
		open();
	};
	const encryptionDetails: UserInfoAction = {
		type: 'communication',
		content: t('E2E_room_details'),
		icon: 'key',
		onClick: showDetails,
	};

	const person = directory?.people.find((person) => person.peer === peer);
	if (!directory || !person || directory.ownChanged || directory.userId === peer) {
		if (checking) return { encryptionDetails };
		if (current?.status === 'pending') return { matrixIdentity: t('Federation_Matrix_Device_pending'), encryptionDetails };
		const matrixIdentity = directory?.ownChanged ? t('Federation_Matrix_Own_identity_changed') : t('E2E_room_devices_unavailable');
		return { matrixIdentity, encryptionDetails };
	}

	const { verified, unsigned } = matrixPersonTrust(person);
	if (unsigned) return { matrixIdentity: t('E2E_room_unsigned_device'), encryptionDetails };
	const identity = verified ? t('Verified') : t('Not_verified');
	const action = verified ? t('Federation_Matrix_Verify_view') : t('Federation_Matrix_Verify_user');
	return {
		matrixIdentity: person.changed ? t('E2E_room_identity_changed') : identity,
		encryptionDetails,
		verifyUser: {
			type: 'communication',
			content: person.changed ? t('Federation_Matrix_Verify_again') : action,
			icon: 'shield-check',
			onClick: verified ? showDetails : () => verify(eligible, peer, memberId),
		},
	};
};
