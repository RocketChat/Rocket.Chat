import type { IconProps } from '@rocket.chat/fuselage';
import { ButtonGroup, Icon } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

import type { ContactDetailRowProps } from './layout/ContactDetailRow';
import ContactDetailRow from './layout/ContactDetailRow';

export type ContactInfoDetailsEntryProps = Pick<ContactDetailRowProps, 'is' | 'aria-labelledby'> & {
	icon: IconProps['name'];
	value: string;
	actions?: ReactNode;
};

const ContactInfoDetailsEntry = ({ icon, value, actions, ...props }: ContactInfoDetailsEntryProps) => (
	<ContactDetailRow icon={<Icon size='x18' name={icon} />} actions={actions && <ButtonGroup>{actions}</ButtonGroup>} {...props}>
		{value}
	</ContactDetailRow>
);

export default ContactInfoDetailsEntry;
