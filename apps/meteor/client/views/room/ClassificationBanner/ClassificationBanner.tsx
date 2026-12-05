import { Box, Text } from '@rocket.chat/fuselage';
import { useSetting } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { useRoom } from '../contexts/RoomContext';
import { useRoomAbacInfo } from '../hooks/useRoomAbacInfo';

type ClassificationBannerProps = {
	/** The bottom copy shows only where the banner is configured for top and bottom, and repeats the top one to the eye only */
	placement?: 'top' | 'bottom';
};

const ClassificationBanner = ({ placement = 'top' }: ClassificationBannerProps) => {
	const { t } = useTranslation();
	const room = useRoom();
	const bannersEnabled = useSetting('ABAC_Classification_Banners_Enabled', false);
	const { data: banner } = useRoomAbacInfo(room._id, room.abacAttributes, {
		enabled: bannersEnabled,
		select: (data) => data.classificationBanner,
	});

	if (!bannersEnabled || !banner || (placement === 'bottom' && banner.position !== 'topAndBottom')) {
		return null;
	}

	return (
		<Box
			{...(placement === 'top'
				? { 'role': 'region', 'aria-live': 'polite', 'aria-label': t('ABAC_Classification_Banner') }
				: { 'aria-hidden': true, 'data-qa': 'classification-banner-bottom' })}
			{...(banner.monospace && { fontFamily: 'mono' })}
			backgroundColor={banner.backgroundColor}
			color={banner.color}
			textTransform={banner.uppercase ? 'uppercase' : 'none'}
			fontScale='c2'
			height='x20'
			display='flex'
			alignItems='center'
			justifyContent='center'
		>
			<Text is='span' truncate>
				{banner.text}
			</Text>
		</Box>
	);
};

export default ClassificationBanner;
