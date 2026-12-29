import { Divider, Icon, Stack, Text } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

import RecoveryRow from './RecoveryRow.js';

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
			<RecoveryRow action={children}>
				<Text fontScale='p2b'>{title}</Text>
				<Text color='secondary-info' fontScale='c1'>
					{hint}
				</Text>
			</RecoveryRow>
		</Stack>
	</>
);

export default RecoveryTaskRow;
