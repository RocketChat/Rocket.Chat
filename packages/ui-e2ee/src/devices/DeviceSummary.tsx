import { Button, Icon, IconButton, Stack, Tag, Text } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import MatrixDeviceIdentity from './MatrixDeviceIdentity.js';
import type { MatrixDeviceRowProps } from './MatrixDeviceRow.js';

type DeviceSummaryProps = Pick<MatrixDeviceRowProps, 'device' | 'onVerify' | 'verificationBusy'> & {
	current: boolean;
	expanded: boolean;
	onToggle: () => void;
};

const DeviceSummary = ({ device, current, onVerify, verificationBusy, expanded, onToggle }: DeviceSummaryProps) => {
	const { t } = useTranslation();
	const pending = device.status === 'pending';
	const fallback = pending ? t('Federation_Matrix_New_browser') : t('Federation_Matrix_Other_browser');
	const name = device.displayName || (current ? t('Federation_Matrix_Current_device') : fallback);
	return (
		<Stack direction='row' align='center' gap='x12'>
			<MatrixDeviceIdentity name={name}>
				{current && device.displayName && `${t('Federation_Matrix_Current_device')} · `}
				{t('Device_ID')} …{device.deviceId.slice(-4)}
			</MatrixDeviceIdentity>
			{pending && onVerify && (
				<Button size='small' variant='primary' disabled={verificationBusy} onPress={() => onVerify(device.deviceId)}>
					{t('Verify')}
				</Button>
			)}
			{pending && !onVerify && <Tag variant='secondary-warning'>{t('Pending')}</Tag>}
			{!pending && (
				<Stack direction='row' align='center' gap='x4'>
					<Icon name='shield-check' color='status-font-on-success' size='x16' />
					<Text fontScale='p2'>{t('Active')}</Text>
				</Stack>
			)}
			<IconButton
				icon={expanded ? 'chevron-down' : 'chevron-right'}
				aria-label={t('Details')}
				aria-expanded={expanded}
				onPress={onToggle}
			/>
		</Stack>
	);
};

export default DeviceSummary;
