import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { Button, Divider, IconButton, LinkButton, Stack, Text } from '@rocket.chat/fuselage';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import DeviceRow from '../devices/DeviceRow.js';
import { deviceName } from '../devices/ownVerificationDevices.js';
import EncryptionDialog from '../layout/EncryptionDialog.js';

export type MatrixDevicePickerProps = {
	devices: MatrixDeviceList['devices'];
	busy: boolean;
	onRequest: (deviceId: string) => void;
	onRefresh: () => void;
	onClose: () => void;
	onRecover?: () => void;
	onHelp: () => void;
};

const MatrixDevicePicker = ({ devices, busy, onRequest, onRefresh, onClose, onRecover, onHelp }: MatrixDevicePickerProps) => {
	const { t } = useTranslation();
	const [expanded, setExpanded] = useState<string>();
	const send = t('Federation_Matrix_Access_send_request');
	const help = devices.length === 1 ? t('Federation_Matrix_Access_cannot_access_device') : t('Federation_Matrix_Access_help');

	return (
		<EncryptionDialog
			title={t('Federation_Matrix_Access_choose_device')}
			onClose={onClose}
			cancel={<Button onPress={onClose}>{t('Back')}</Button>}
		>
			{devices.length > 0 && <Text>{t('Federation_Matrix_Access_choose_device_hint')}</Text>}
			<Stack gap='x16'>
				<Stack direction='row' align='center' justify='space-between'>
					<Text fontScale='p2m' color='secondary-info'>
						{t('Federation_Matrix_Access_verified_devices')}
					</Text>
					<IconButton icon='refresh' size='small' aria-label={t('Federation_Matrix_Refresh_devices')} disabled={busy} onPress={onRefresh} />
				</Stack>
				{devices.map(({ deviceId, displayName }) => {
					const name = deviceName(deviceId, displayName) ?? t('Federation_Matrix_Other_browser');
					const open = expanded === deviceId;
					return (
						<DeviceRow
							key={deviceId}
							name={name}
							hint={`${t('Device_ID')} · …${deviceId.slice(-4)}`}
							detailsLabel={`${t('Details')}: ${name} · ${deviceId}`}
							expanded={open}
							onToggle={() => setExpanded(open ? undefined : deviceId)}
							status={
								<Button
									variant='primary'
									size='small'
									data-testid='matrix-verify-request'
									data-peer-device={deviceId}
									aria-label={`${send}: ${name} · ${deviceId}`}
									disabled={busy}
									onPress={() => onRequest(deviceId)}
								>
									{send}
								</Button>
							}
						>
							{open && (
								<Text fontScale='c1' breakWords>
									{t('Federation_Matrix_Access_full_device_id')}: {deviceId}
								</Text>
							)}
						</DeviceRow>
					);
				})}
				<Divider flush />
				{(busy || devices.length === 0) && (
					<Text role='status' color='secondary-info'>
						{busy ? t('Loading') : t('Federation_Matrix_Verify_no_devices')}
					</Text>
				)}
			</Stack>
			<Text>
				<LinkButton disabled={busy} onPress={onRecover ?? onHelp}>
					{onRecover ? t('Federation_Matrix_Access_key_instead') : help}
				</LinkButton>
			</Text>
		</EncryptionDialog>
	);
};

export default MatrixDevicePicker;
