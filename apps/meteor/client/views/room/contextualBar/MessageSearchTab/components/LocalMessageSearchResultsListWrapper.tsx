import { useTranslation } from 'react-i18next';

import type { NavigableListProps } from '../../../../../components/NavigableList';
import NavigableList from '../../../../../components/NavigableList';
import { isMessageRow, messageRowSelector } from '../../../../../hooks/useMessageRowListNavigation';

/** The `List` of the virtualized local search hits: the arrow keys move between the messages. */
const LocalMessageSearchResultsListWrapper = (props: Omit<NavigableListProps, 'aria-label' | 'isItem' | 'rowSelector'>) => {
	const { t } = useTranslation();

	return <NavigableList aria-label={t('Search_Messages')} isItem={isMessageRow} rowSelector={messageRowSelector} {...props} />;
};

export default LocalMessageSearchResultsListWrapper;
