import { Box, Divider, Icon, Stack, Text } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type RecoveryTaskRowProps = {
	state: 'complete' | 'waiting' | 'action';
	title: string;
	hint: string;
	children: ReactNode;
};

const icons = {
	complete: { name: 'circle-check', color: 'status-font-on-success' },
	waiting: { name: 'clock', color: 'secondary-info' },
	action: { name: 'circle-exclamation', color: 'status-font-on-warning' },
} as const;

const RecoveryTaskRow = ({ state, title, hint, children }: RecoveryTaskRowProps) => (
	<>
		<Divider flush />
		<Stack direction='row' align='center' gap='x12' role='group' aria-label={title}>
			<Icon {...icons[state]} size='x20' />
			<Box display='flex' flexGrow={1} flexShrink={1} alignItems='center' flexWrap='wrap' gap='x12'>
				<Box display='flex' flexDirection='column' flexBasis={208} flexGrow={1}>
					<Text fontScale='p2b'>{title}</Text>
					<Text color='secondary-info' fontScale='c1'>
						{hint}
					</Text>
				</Box>
				{children}
			</Box>
		</Stack>
	</>
);

export default RecoveryTaskRow;
