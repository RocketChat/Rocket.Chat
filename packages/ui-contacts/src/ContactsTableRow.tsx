import { useFocusRing } from '@react-aria/focus';
import { useHover } from '@react-aria/interactions';
import type { IContactPublic, Serialized } from '@rocket.chat/core-typings';
import { Icon, Stack, Tag, Text } from '@rocket.chat/fuselage';
import { BaseAvatar } from '@rocket.chat/ui-avatar';
import { GenericTableCell, GenericTableRow } from '@rocket.chat/ui-client';
import { useContactAvatarPath } from '@rocket.chat/ui-contexts';
import type { KeyboardEvent } from 'react';

import ContactFavoriteToggle from './ContactFavoriteToggle';
import ContactMenu from './ContactMenu';
import type { ContactsColumns } from './hooks/useContactsColumns';
import ContactsTableName from './layout/ContactsTableName';
import ContactsTableTags from './layout/ContactsTableTags';

export type ContactsTableRowProps = {
	contact: Serialized<IContactPublic>;
	columns: ContactsColumns;
	onClick: () => void;
	onEdit: () => void;
	onDeleted: () => void;
};

const ContactsTableRow = ({ contact, columns, onClick, onEdit, onDeleted }: ContactsTableRowProps) => {
	const { _id, source, displayName, emails, phones, categories, companyName, officeLocation, avatarETag, _updatedAt } = contact;
	const getContactAvatarPath = useContactAvatarPath();

	const { hoverProps, isHovered } = useHover({});
	const { focusProps, isFocusVisible } = useFocusRing({ within: true });

	const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
		if (event.key !== 'Enter' || event.target !== event.currentTarget) {
			return;
		}

		event.preventDefault();
		onClick();
	};

	return (
		<GenericTableRow key={_id} tabIndex={0} role='link' action onClick={onClick} onKeyDown={handleKeyDown} {...hoverProps} {...focusProps}>
			<GenericTableCell>
				<ContactFavoriteToggle contact={contact} revealed={isHovered || isFocusVisible} />
			</GenericTableCell>
			{columns.isVisible('displayName') && (
				<GenericTableCell truncate>
					<ContactsTableName
						avatar={<BaseAvatar size='x28' url={getContactAvatarPath({ contactId: _id, etag: avatarETag ?? _updatedAt })} />}
					>
						<Text fontScale='p2' truncate>
							{displayName}
						</Text>
					</ContactsTableName>
				</GenericTableCell>
			)}
			{columns.isVisible('emails.address') && <GenericTableCell truncate>{emails[0]?.address}</GenericTableCell>}
			{columns.isVisible('phones.raw') && <GenericTableCell truncate>{phones[0]?.raw}</GenericTableCell>}
			{columns.isVisible('categories') && (
				<GenericTableCell>
					{source === 'local' ? (
						<Stack direction='row'>
							<Tag variant='secondary' medium icon={<Icon name='address-book' size='x18' />}>
								Rocket.Chat
							</Tag>
						</Stack>
					) : (
						<ContactsTableTags>
							{categories?.map((category) => (
								<Tag medium key={category} variant='secondary'>
									{category}
								</Tag>
							))}
						</ContactsTableTags>
					)}
				</GenericTableCell>
			)}
			{columns.isVisible('companyName') && <GenericTableCell truncate>{companyName}</GenericTableCell>}
			{columns.isVisible('officeLocation') && <GenericTableCell truncate>{officeLocation}</GenericTableCell>}
			<GenericTableCell onClick={(event) => event.stopPropagation()}>
				<ContactMenu contact={contact} onEdit={onEdit} onDeleted={onDeleted} />
			</GenericTableCell>
		</GenericTableRow>
	);
};

export default ContactsTableRow;
