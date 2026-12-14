import { IconButton, Item, ItemActions, ItemContent, ItemLink, ItemRow, ItemTitle, Tag } from '@rocket.chat/fuselage';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import type { ConferenceLink } from './ConferenceLink';

export type ConferenceLinkListItemProps = {
	link: ConferenceLink;
	canManage: boolean;
	/** Opens the link in the call window, which is only brought forward when it is already in the link's conference. */
	onOpen: (link: ConferenceLink) => void;
	onCopy: (link: ConferenceLink) => void;
	onEdit: (link: ConferenceLink) => void;
	onDelete: (link: ConferenceLink) => void;
};

const ConferenceLinkListItem = ({ link, canManage, onOpen, onCopy, onEdit, onDelete }: ConferenceLinkListItemProps) => {
	const { t } = useTranslation();
	const ongoingId = useId();

	return (
		<Item is='li' inset='lg'>
			<ItemContent>
				<ItemRow>
					<ItemTitle>
						<ItemLink is='button' aria-describedby={link.ongoing ? ongoingId : undefined} onClick={() => onOpen(link)}>
							{link.title}
						</ItemLink>
					</ItemTitle>
					{link.ongoing && (
						<Tag id={ongoingId} variant='primary'>
							{t('Ongoing')}
						</Tag>
					)}
				</ItemRow>
			</ItemContent>
			<ItemActions reveal='hover'>
				<IconButton size='small' icon='copy' title={t('Copy_link')} onClick={() => onCopy(link)} />
				{canManage && <IconButton size='small' icon='pencil' title={t('Edit')} onClick={() => onEdit(link)} />}
				{canManage && <IconButton size='small' icon='trash' title={t('Delete')} onClick={() => onDelete(link)} />}
			</ItemActions>
		</Item>
	);
};

export default ConferenceLinkListItem;
