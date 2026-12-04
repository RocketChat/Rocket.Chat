import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type SecurityPolicyFactsProps = {
	facts: { label: string; value: ReactNode }[];
};

/**
 * What a security policy holds, one fact per row: a narrow column of quiet labels beside the values, which may run
 * over several lines.
 */
const SecurityPolicyFacts = ({ facts }: SecurityPolicyFactsProps) => (
	<Box is='dl' display='grid' style={{ gridTemplateColumns: '132px 1fr', rowGap: 16, columnGap: 16 }} margin={0} fontScale='c1'>
		{facts.map(({ label, value }) => (
			<Box key={label} display='contents'>
				<Box is='dt' color='hint'>
					{label}
				</Box>
				<Box is='dd' color='default' margin={0}>
					{value}
				</Box>
			</Box>
		))}
	</Box>
);

export default SecurityPolicyFacts;
