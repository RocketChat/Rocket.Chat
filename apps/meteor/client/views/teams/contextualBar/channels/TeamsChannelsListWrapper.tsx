import { useTranslation } from 'react-i18next';

import type { NavigableListProps } from '../../../../components/NavigableList';
import NavigableList from '../../../../components/NavigableList';

const TeamsChannelsListWrapper = (props: Omit<NavigableListProps, 'aria-label'>) => {
	const { t } = useTranslation();

	return <NavigableList aria-label={t('Team_Channels')} {...props} />;
};

export default TeamsChannelsListWrapper;
