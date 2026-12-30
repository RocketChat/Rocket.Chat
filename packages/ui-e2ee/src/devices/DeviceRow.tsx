import { Divider, IconButton, Stack } from '@rocket.chat/fuselage';
import { DeviceIcon, IdentityCell } from '@rocket.chat/ui-client';
import type { ReactNode } from 'react';

export type DeviceRowProps = {
	name: string;
	/** What tells this device apart from another one with the same name. */
	hint: string;
	status?: ReactNode;
	detailsLabel: string;
	expanded: boolean;
	onToggle: () => void;
	children?: ReactNode;
};

const DeviceRow = ({ name, hint, status, detailsLabel, expanded, onToggle, children }: DeviceRowProps) => (
	<>
		<Divider flush />
		<Stack direction='row' align='center' justify='space-between' gap='x12' wrap>
			<IdentityCell media={<DeviceIcon deviceType='browser' />} title={name} subtitle={hint} multiline />
			<Stack direction='row' align='center' gap='x12'>
				{status}
				<IconButton
					size='small'
					icon={expanded ? 'chevron-down' : 'chevron-right'}
					aria-label={detailsLabel}
					aria-expanded={expanded}
					onPress={onToggle}
				/>
			</Stack>
		</Stack>
		{children}
	</>
);

export default DeviceRow;
