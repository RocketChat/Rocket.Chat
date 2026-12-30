import type { IRoom } from '@rocket.chat/core-typings';
import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { Button, Callout, Field, Text } from '@rocket.chat/fuselage';
import { resetNotice, useSignOutToVerify } from '@rocket.chat/ui-e2ee/devices/deviceNotices';
import type { EncryptionNotice } from '@rocket.chat/ui-e2ee/layout/EncryptionNoticeItem';
import EncryptionNotices from '@rocket.chat/ui-e2ee/layout/EncryptionNotices';
import { backupNotices } from '@rocket.chat/ui-e2ee/recovery/backupNotices';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MEGOLM_ALGORITHM } from '../../../../../lib/isMatrixEncryptedMessage';
import MatrixEncryptionDetailsPerson from './MatrixEncryptionDetailsPerson';
import RoomEncryptionDetails, { type RoomEncryptionSection } from './RoomEncryptionDetails';
import { useMatrixRoomStatus } from './useMatrixRoomStatus';

type MatrixEncryptionDetailsProps = { room: IRoom };

const getBackupNotice = (list: MatrixDeviceList) => {
	if (list.backupStale) return 'Federation_Matrix_Backup_stale';
	if (!list.recoveryEnabled) return 'E2E_room_recovery_off';
	if (!list.hasBackupKey) return 'E2E_room_recovery_locked';
	switch (list.backupState?.rotation) {
		case 'preparing':
			return 'Federation_Matrix_Rotation_preparing';
		case 'ready':
			return 'Federation_Matrix_Rotation_ready';
		case 'committing':
			return 'Federation_Matrix_Rotation_committing';
	}
	if (!list.backupState) return 'E2E_room_recovery_unknown';
};

const getBackupSection = (list: MatrixDeviceList, t: TFunction): RoomEncryptionSection => {
	const title = t('E2E_room_matrix_backup');
	const notice = getBackupNotice(list);
	if (notice || !list.backupState) return { title, text: notice && t(notice) };
	return { title, notices: [backupNotices({ state: list.backupState, failed: false }, t)] };
};

const pageSize = 10;

const MatrixEncryptionDetails = ({ room }: MatrixEncryptionDetailsProps) => {
	const { t } = useTranslation();
	const { list, current, revoked, checking, directory, retry } = useMatrixRoomStatus(room);
	const [limit, setLimit] = useState(pageSize);
	const [technical, setTechnical] = useState(false);

	const signOut = useSignOutToVerify();
	if (revoked) {
		const notice = revoked.identityReset
			? resetNotice('identity-reset', signOut, t)
			: { type: 'danger' as const, text: t('Federation_Matrix_Device_revoked') };
		return <EncryptionNotices notices={[notice]} />;
	}

	const accessNotices = (): EncryptionNotice[] => {
		if (current?.status === 'pending') return [{ type: 'info', text: t('Federation_Matrix_Device_pending') }];
		if (checking) return [{ type: 'text', announce: true, text: t('Loading') }];
		if (directory) return [];
		return [
			{
				type: 'warning',
				text: list ? t('E2E_room_devices_unavailable') : t('Federation_Matrix_Device_error'),
				actions: [{ label: t('Retry'), onPress: () => void retry() }],
			},
		];
	};

	return (
		<>
			<RoomEncryptionDetails
				description={t('E2E_room_devices_description')}
				notices={accessNotices()}
				sections={list ? [getBackupSection(list, t)] : []}
			>
				{directory && current?.status === 'active' && (
					<>
						<Text is='h3' fontScale='p2m'>
							{t('People')}
						</Text>
						{directory.ownChanged && <Callout type='danger'>{t('Federation_Matrix_Own_identity_changed')}</Callout>}
						{directory.peerChanged && <Callout type='warning'>{t('Federation_Matrix_Identity_changed')}</Callout>}
						{directory.people.slice(0, limit).map((person) => (
							<MatrixEncryptionDetailsPerson
								key={person.peer}
								person={person}
								room={room}
								userId={directory.userId}
								currentDeviceId={current.deviceId}
								ownChanged={directory.ownChanged}
							/>
						))}
						{limit < directory.people.length && <Button onPress={() => setLimit(limit + pageSize)}>{t('Show_more')}</Button>}
					</>
				)}
			</RoomEncryptionDetails>
			<Button aria-expanded={technical} onPress={() => setTechnical(!technical)}>
				{t('E2E_room_technical_details')}
			</Button>
			{technical && (
				<Field>
					<Text>{t('E2E_room_matrix_protocol')}</Text>
					<Text>{MEGOLM_ALGORITHM}</Text>
				</Field>
			)}
		</>
	);
};

export default MatrixEncryptionDetails;
