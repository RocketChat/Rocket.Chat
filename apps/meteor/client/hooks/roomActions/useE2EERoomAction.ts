import { isRoomFederated, isRoomNativeFederated, type IRoom } from '@rocket.chat/core-typings';
import { isE2EEReady } from '@rocket.chat/ddp-client/e2ee';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { imperativeModal, useHasLicenseModule } from '@rocket.chat/ui-client';
import { useSetting, usePermission, useEndpoint, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import type { RoomToolboxActionConfig } from '@rocket.chat/ui-contexts';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { getRoomTypeTranslation } from '../../lib/getRoomTypeTranslation';
import { useRoom, useRoomSubscription } from '../../views/room/contexts/RoomContext';
import { useRoomEncryption } from '../../views/room/Header/icons/useRoomEncryption';
import { useRoomEncryptionDetails } from '../../views/room/Header/icons/useRoomEncryptionDetails';
import { useE2EERoomStatus } from '../../views/room/hooks/useE2EERoomStatus';
import { useE2EEState } from '../../views/room/hooks/useE2EEState';
import BaseDisableE2EEModal from '../../views/room/modals/E2EEModals/BaseDisableE2EEModal';
import EnableE2EEModal from '../../views/room/modals/E2EEModals/EnableE2EEModal';
import EnableMatrixEncryptionModal from '../../views/room/modals/E2EEModals/EnableMatrixEncryptionModal';
import { useIsFederationEnabled } from '../useIsFederationEnabled';

function useCanEnableMatrixEncryption(room: IRoom) {
	const federationEnabled = useIsFederationEnabled();
	const encryptedFederation = useSetting('Federation_Service_Join_Encrypted_Rooms', false);
	const canAccessFederation = usePermission('access-federation');
	const { data: licensed } = useHasLicenseModule('federation');
	const encryption = useRoomEncryption(room);
	return (
		federationEnabled &&
		encryptedFederation &&
		canAccessFederation &&
		licensed &&
		encryption === 'clear' &&
		isRoomNativeFederated(room) &&
		!room.archived &&
		!room.broadcast &&
		!room.teamMain &&
		!room.prid &&
		!room.xmppFederation &&
		(room.t === 'p' ||
			(room.t === 'd' && room.usersCount === 2 && (!room.uids || (room.uids.length === 2 && room.uids[0] !== room.uids[1]))))
	);
}

export const useEncryptionDetailsRoomAction = () => {
	const { encrypted, open } = useRoomEncryptionDetails(useRoom());
	return useMemo(
		(): RoomToolboxActionConfig | undefined =>
			encrypted
				? {
						id: 'encryption-details',
						groups: ['direct', 'direct_multiple', 'group', 'team'],
						title: 'E2E_room_details',
						icon: 'key',
						order: 15,
						action: open,
						type: 'organization',
					}
				: undefined,
		[encrypted, open],
	);
};

export const useE2EERoomAction = () => {
	const enabled = useSetting('E2E_Enable', false);
	const room = useRoom();
	const subscription = useRoomSubscription();
	const ready = isE2EEReady(useE2EEState());
	const { canResetKey } = useE2EERoomStatus(room._id);
	const readyToEncrypt = ready || room.encrypted;
	const permittedToToggleEncryption = usePermission('toggle-room-e2e-encryption', room._id);
	const permittedToEditRoom = usePermission('edit-room', room._id);
	const canEditEncryption = room.t === 'd' || (permittedToEditRoom && permittedToToggleEncryption);
	const federated = isRoomFederated(room);
	const canEnableMatrix =
		useCanEnableMatrixEncryption(room) &&
		federated &&
		canEditEncryption &&
		subscription &&
		!subscription.status &&
		!subscription.blocked &&
		!subscription.blocker &&
		!subscription.archived;
	const canToggleNative = !federated && !room.federation && !room.xmppFederation && enabled && canEditEncryption && readyToEncrypt;
	const { t } = useTranslation();
	const dispatchToastMessage = useToastMessageDispatch();

	const enabledOnRoom = !!room.encrypted;

	const roomType = useMemo(() => getRoomTypeTranslation(room)?.toLowerCase(), [room]);

	const roomId = room._id;

	const toggleE2E = useEndpoint('POST', '/v1/rooms.saveRoomSettings');

	const canResetRoomKey = enabled && canResetKey && (room.t === 'd' || permittedToToggleEncryption);

	const handleToogleE2E = async () => {
		const { success } = await toggleE2E({ rid: room._id, encrypted: !room.encrypted });
		if (!success) {
			return;
		}

		imperativeModal.close();

		dispatchToastMessage({
			type: 'success',
			message: room.encrypted
				? t('E2E_Encryption_disabled_for_room', { roomName: room.name })
				: t('E2E_Encryption_enabled_for_room', { roomName: room.name }),
		});

		if (subscription?.autoTranslate) {
			dispatchToastMessage({ type: 'success', message: t('AutoTranslate_Disabled_for_room', { roomName: room.name }) });
		}
	};

	const action = useStableCallback(() => {
		if (canEnableMatrix && isRoomNativeFederated(room)) {
			const modal = imperativeModal.open({
				component: EnableMatrixEncryptionModal,
				props: {
					rid: roomId,
					roomId: room.federation.mrid,
					direct: room.t === 'd',
					onClose: () => modal.close(),
				},
			});
			return;
		}

		if (!canToggleNative) return;

		if (enabledOnRoom) {
			imperativeModal.open({
				component: BaseDisableE2EEModal,
				props: {
					onClose: imperativeModal.close,
					onConfirm: () => {
						void handleToogleE2E();
					},
					roomType,
					roomId,
					canResetRoomKey,
				},
			});
		} else {
			imperativeModal.open({
				component: EnableE2EEModal,
				props: {
					onClose: imperativeModal.close,
					onConfirm: () => {
						void handleToogleE2E();
					},
					roomType,
				},
			});
		}
	});

	return useMemo((): RoomToolboxActionConfig | undefined => {
		if (!canEnableMatrix && !canToggleNative) {
			return undefined;
		}

		return {
			id: 'e2e',
			groups: ['direct', 'direct_multiple', 'group', 'team'],
			title: enabledOnRoom ? 'Disable_E2E_encryption' : 'Enable_E2E_encryption',
			icon: 'key',
			order: 14,
			action,
			type: 'organization',
		};
	}, [canEnableMatrix, canToggleNative, enabledOnRoom, action]);
};
