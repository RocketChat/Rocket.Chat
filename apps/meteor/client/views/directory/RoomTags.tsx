import type { IRoom, Serialized } from '@rocket.chat/core-typings';
import { useTranslation } from 'react-i18next';

import TagList from '../../components/TagList';

export type RoomTagsProps = {
	room: Serialized<IRoom>;
};

const RoomTags = ({ room }: RoomTagsProps) => {
	const { t } = useTranslation();

	const tags = [room.archived && t('Archived'), room.default && t('default'), room.featured && t('featured')].filter((tag): tag is string =>
		Boolean(tag),
	);

	if (!tags.length) {
		return null;
	}

	return <TagList tags={tags} variant='secondary' />;
};

export default RoomTags;
