import { Box, Text } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type ContactIdentityProps = {
	avatar: ReactNode;
	name: ReactNode;
	/** A quieter line under the name, such as the date of the last chat. */
	detail?: ReactNode;
	/** A control at the end of the row, such as an edit button. */
	action?: ReactNode;
};

/**
 * Who a contact is: their avatar and name, with an action at the end of the row.
 */
const ContactIdentity = ({ avatar, name, detail, action }: ContactIdentityProps) => (
	<Box paddingBlock='x16' display='flex' alignItems='center' justifyContent='space-between' gap='x8'>
		<Box display='flex' gap='x16' withTruncatedText>
			{avatar}
			<Box display='flex' flexDirection='column' withTruncatedText>
				<Text fontScale='h4' truncate>
					{name}
				</Text>
				{detail && <Text fontScale='c1'>{detail}</Text>}
			</Box>
		</Box>
		{action}
	</Box>
);

export default ContactIdentity;
