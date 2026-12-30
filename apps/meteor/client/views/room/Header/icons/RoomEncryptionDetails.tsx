import { Field, Text } from '@rocket.chat/fuselage';
import type { EncryptionNotice } from '@rocket.chat/ui-e2ee/layout/EncryptionNoticeItem';
import EncryptionNotices, { type EncryptionNoticeGroup } from '@rocket.chat/ui-e2ee/layout/EncryptionNotices';
import type { ReactNode } from 'react';

export type RoomEncryptionSection = {
	title: string;
	text?: string;
	notices?: (EncryptionNotice | EncryptionNoticeGroup)[];
};

export type RoomEncryptionDetailsProps = {
	description: string;
	notices?: EncryptionNotice[];
	sections: RoomEncryptionSection[];
	/** What only one of the encryptions can tell, shown before the sections. */
	children?: ReactNode;
};

/** How the messages of a room are encrypted, whichever encryption protects them. */
const RoomEncryptionDetails = ({ description, notices = [], sections, children }: RoomEncryptionDetailsProps) => (
	<>
		<Text>{description}</Text>
		<EncryptionNotices notices={notices} />
		{children}
		{sections.map(({ title, text, notices = [] }) => (
			<Field key={title}>
				<Text is='h3' fontScale='p2m'>
					{title}
				</Text>
				{text && <Text>{text}</Text>}
				<EncryptionNotices notices={notices} />
			</Field>
		))}
	</>
);

export default RoomEncryptionDetails;
