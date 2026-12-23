import { Button, Divider, IconButton, LinkButton, Stack, Text } from '@rocket.chat/fuselage';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import DeviceIcon from '../../../components/deviceManagement/DeviceIcon';
import type { MatrixDeviceList } from '../../../lib/e2ee/matrix/MatrixClient';
import MatrixRecoveryDialog from './MatrixRecoveryDialog';
import { deviceName } from './ownVerificationDevices';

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
		<MatrixRecoveryDialog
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
						<Stack key={deviceId} gap='x16'>
							<Divider flush />
							<Stack gap='x8'>
								<Stack direction='row' align='center' gap='x12' wrap justify='end'>
									<Stack direction='row' align='center' gap='x12' grow>
										<DeviceIcon deviceType='browser' />
										<Stack grow gap='x4'>
											<Text fontScale='p2m' breakWords>
												{name}
											</Text>
											<Text fontScale='c1' color='secondary-info'>
												{t('Device_ID')} · …{deviceId.slice(-4)}
											</Text>
										</Stack>
									</Stack>
									<Stack direction='row' align='center' gap='x12'>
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
										<IconButton
											size='small'
											icon={open ? 'chevron-down' : 'chevron-right'}
											aria-expanded={open}
											aria-label={`${t('Details')}: ${name} · ${deviceId}`}
											onPress={() => setExpanded(open ? undefined : deviceId)}
										/>
									</Stack>
								</Stack>
								{open && (
									<Text fontScale='c1' breakWords>
										{t('Federation_Matrix_Access_full_device_id')}: {deviceId}
									</Text>
								)}
							</Stack>
						</Stack>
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
		</MatrixRecoveryDialog>
	);
};

export default MatrixDevicePicker;
