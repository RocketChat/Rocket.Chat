import { GenericNoResults } from '@rocket.chat/ui-client';
import type { TranslationKey } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import type { RoomListFilter } from '../lib/roomListFilters';
import { ROOM_LIST_FILTER_ICONS } from '../lib/roomListFilters';

const content: Readonly<Record<RoomListFilter, { title: TranslationKey; description: TranslationKey }>> = {
	unread: { title: 'No_unread_rooms', description: 'No_unread_rooms_description' },
	mentions: { title: 'No_mentions', description: 'No_rooms_with_mentions_description' },
	drafts: { title: 'No_drafts', description: 'No_drafts_description' },
};

/** Stands in for the room list while a filter is on and no room matches it, saying what the filter looks for. */
const RoomListFilterEmpty = ({ filter }: { filter: RoomListFilter }) => {
	const { t } = useTranslation();
	const { title, description } = content[filter];

	return <GenericNoResults icon={ROOM_LIST_FILTER_ICONS[filter]} title={t(title)} description={t(description)} />;
};

export default RoomListFilterEmpty;
