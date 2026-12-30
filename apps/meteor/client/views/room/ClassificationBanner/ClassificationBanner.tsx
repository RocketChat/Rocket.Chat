import { Text } from '@rocket.chat/fuselage';
import { useSetting } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { useRoom } from '../contexts/RoomContext';
import { useRoomAbacInfo } from '../hooks/useRoomAbacInfo';
import ClassificationBannerBar from './layout/ClassificationBannerBar';

const ClassificationBanner = () => {
	const { t } = useTranslation();
	const room = useRoom();
	const bannersEnabled = useSetting('ABAC_Classification_Banners_Enabled', false);
	const { data: banner } = useRoomAbacInfo(room._id, room.abacAttributes, {
		enabled: bannersEnabled,
		select: (data) => data.classificationBanner,
	});

	if (!bannersEnabled || !banner) {
		return null;
	}

	return (
		<ClassificationBannerBar
			aria-label={t('ABAC_Classification_Banner')}
			backgroundColor={banner.backgroundColor}
			color={banner.color}
			uppercase={banner.uppercase}
			monospace={banner.monospace}
		>
			<Text is='span' truncate>
				{banner.text}
			</Text>
		</ClassificationBannerBar>
	);
};

export default ClassificationBanner;
