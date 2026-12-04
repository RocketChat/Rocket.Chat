import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type SecurityPolicyFileCardProps = {
	icon: ReactNode;
	name: ReactNode;
	details: ReactNode;
};

/**
 * The tinted card at the top of a security policy dialog that shows the policy file: its icon, then its name over
 * its size and type.
 */
const SecurityPolicyFileCard = ({ icon, name, details }: SecurityPolicyFileCardProps) => (
	<Box
		display='flex'
		alignItems='center'
		padding='x16'
		borderRadius='medium'
		borderWidth='default'
		borderColor='extra-light'
		backgroundColor='surface-tint'
	>
		{icon}
		<Box flexGrow={1} withTruncatedText marginInlineStart='x16' display='flex' flexDirection='column'>
			{name}
			{details}
		</Box>
	</Box>
);

export default SecurityPolicyFileCard;
