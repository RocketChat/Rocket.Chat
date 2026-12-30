import { Box, Icon } from '@rocket.chat/fuselage';
import type { Keys as IconName } from '@rocket.chat/icons';

const iconMap: Record<string, IconName> = {
	'browser': 'desktop',
	'mobile': 'mobile',
	'desktop-app': 'desktop',
	'mobile-app': 'mobile',
};

export type DeviceIconProps = { deviceType: string };

const DeviceIcon = ({ deviceType }: DeviceIconProps) => (
	<Box
		is='span'
		display='inline-flex'
		alignItems='center'
		justifyContent='center'
		padding='x4'
		backgroundColor='selected'
		color='hint'
		size='x24'
		borderRadius='full'
	>
		<Icon name={iconMap[deviceType] || 'globe'} size='x16' />
	</Box>
);

export default DeviceIcon;
