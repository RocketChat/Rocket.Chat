import { Stack, Text } from '@rocket.chat/fuselage';
import { DeviceIcon } from '@rocket.chat/ui-client';
import type { ReactNode } from 'react';


type MatrixDeviceIdentityProps = { name: string; children: ReactNode };

const MatrixDeviceIdentity = ({ name, children }: MatrixDeviceIdentityProps) => (
	<Stack direction='row' align='center' gap='x12' grow>
		<DeviceIcon deviceType='browser' />
		<Stack grow gap='x4'>
			<Text fontScale='p2m' breakWords>
				{name}
			</Text>
			<Text fontScale='c1' color='secondary-info'>
				{children}
			</Text>
		</Stack>
	</Stack>
);

export default MatrixDeviceIdentity;
