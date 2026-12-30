import type { IRoom } from '@rocket.chat/core-typings';
import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { Button, Callout, Field, Text } from '@rocket.chat/fuselage';
import { resetNotice, useSignOutToVerify } from '@rocket.chat/ui-e2ee/devices/deviceNotices';
import EncryptionNotices from '@rocket.chat/ui-e2ee/layout/EncryptionNotices';
import { backupNotices } from '@rocket.chat/ui-e2ee/recovery/backupNotices';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MEGOLM_ALGORITHM } from '../../../../../lib/isMatrixEncryptedMessage';
import MatrixEncryptionDetailsPerson from './MatrixEncryptionDetailsPerson';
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

const pageSize = 10;

const MatrixEncryptionDetails = ({ room }: MatrixEncryptionDetailsProps) => {
	const { t } = useTranslation();
	const { list, current, revoked, checking, directory, retry } = useMatrixRoomStatus(room);
	const [limit, setLimit] = useState(pageSize);
	const notice = list && getBackupNotice(list);
	const [technical, setTechnical] = useState(false);

	const signOut = useSignOutToVerify();
	if (revoked) {
		const notice = revoked.identityReset
			? resetNotice('identity-reset', signOut, t)
			: { type: 'danger' as const, text: t('Federation_Matrix_Device_revoked') };
		return <EncryptionNotices notices={[notice]} />;
	}

	return (
		<>
			<Text>{t('E2E_room_devices_description')}</Text>
			{current?.status === 'pending' && <Callout type='info'>{t('Federation_Matrix_Device_pending')}</Callout>}
			{checking && <Text role='status'>{t('Loading')}</Text>}
			{!checking && !directory && current?.status !== 'pending' && (
				<>
					<Callout type='warning'>{list ? t('E2E_room_devices_unavailable') : t('Federation_Matrix_Device_error')}</Callout>
					<Button onPress={() => void retry()}>{t('Retry')}</Button>
				</>
			)}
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
			{list && (
				<Field>
					<Text is='h3' fontScale='p2m'>
						{t('E2E_room_matrix_backup')}
					</Text>
					{notice && <Text>{t(notice)}</Text>}
					{!notice && list.backupState && <EncryptionNotices notices={[backupNotices({ state: list.backupState, failed: false }, t)]} />}
				</Field>
			)}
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
