import { Box, Icon, Text } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type UsageDataBriefingProps = {
	title: ReactNode;
	/** The briefing's paragraphs. */
	children: ReactNode;
};

/**
 * A panel explaining what usage data is collected and why, under an info icon and a heading.
 */
const UsageDataBriefing = ({ title, children }: UsageDataBriefingProps) => (
	<Box backgroundColor='light' padding='x20' paddingBlockEnd='x24' borderRadius='medium'>
		<Box display='flex' flexDirection='row' alignItems='center' marginBlockEnd='x20'>
			<Box
				display='flex'
				justifyContent='center'
				alignItems='center'
				borderRadius='small'
				padding='x4'
				marginInlineEnd='x8'
				backgroundColor='status-background-info'
				color='info'
			>
				<Icon name='info' size={20} />
			</Box>
			<Text is='h2' fontScale='h4'>
				{title}
			</Text>
		</Box>
		<Box display='flex' flexDirection='column' gap='x16'>
			{children}
		</Box>
	</Box>
);

export default UsageDataBriefing;
