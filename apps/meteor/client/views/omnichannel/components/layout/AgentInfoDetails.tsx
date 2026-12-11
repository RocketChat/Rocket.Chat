import { Box } from '@rocket.chat/fuselage';
import type { ReactNode, ComponentProps } from 'react';

import * as UserStatus from '../../../../components/UserStatus';

export type AgentInfoDetailsProps = ComponentProps<typeof Box> & {
	name: string | undefined;
	status: ReactNode;
	shortName?: string;
};

/**
 * A person's status, name and short identifier on one line, the name cut with an ellipsis when it does not fit.
 */
const AgentInfoDetails = ({ name, shortName, status = <UserStatus.Offline />, ...props }: AgentInfoDetailsProps) => (
	<Box
		display='flex'
		title={name}
		flexGrow={0}
		flexShrink={1}
		flexBasis={0}
		alignItems='center'
		fontScale='h4'
		color='default'
		withTruncatedText
		{...props}
	>
		{status}{' '}
		<Box marginInlineStart='x8' flexGrow={1} withTruncatedText>
			{name}
		</Box>
		{shortName && (
			<Box display='flex' marginInlineStart='x8' marginBlock='x8' justifyContent='center' fontScale='c1'>
				({shortName})
			</Box>
		)}
	</Box>
);

export default AgentInfoDetails;
