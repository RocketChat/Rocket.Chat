import { Box, Divider, Stack, Text } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type RecoveryRowProps = {
	id?: string;
	/** Where a link to the recovery key itself lands. */
	keyId?: string;
	icon: ReactNode;
	title: string;
	hint?: string;
	action: ReactNode;
	children?: ReactNode;
};

/** One encryption's recovery status with its action, which wraps below the status when the space is narrow. */
const RecoveryRow = ({ id, keyId, icon, title, hint, action, children }: RecoveryRowProps) => (
	<>
		<Divider flush />
		<Stack id={id} direction='row' align='center' gap='x12' role='group' aria-label={title}>
			{icon}
			<Box display='flex' flexGrow={1} flexShrink={1} minWidth={0} alignItems='center' flexWrap='wrap' gap='x12'>
				<Box id={keyId} display='flex' flexDirection='column' flexBasis={208} flexGrow={1} minWidth={0}>
					<Text fontScale='p2m'>{title}</Text>
					{hint && (
						<Text color='secondary-info' fontScale='c1'>
							{hint}
						</Text>
					)}
					{children}
				</Box>
				{action}
			</Box>
		</Stack>
	</>
);

export default RecoveryRow;
