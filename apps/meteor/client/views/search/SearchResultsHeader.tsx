import type { AppliedFilter } from '@rocket.chat/ai-search';
import { formatAppliedFilter } from '@rocket.chat/ai-search';
import { Chip, Stack, Text } from '@rocket.chat/fuselage';
import type { ReactElement } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { useDiscussionFilterLabels } from './hooks/useDiscussionFilterLabels';
import SearchTitle from './layout/SearchTitle';
import ChipList from '../../components/ChipList';

export type SearchResultsHeaderProps = {
	query: string;
	filters: AppliedFilter[];
};

const SearchResultsHeader = ({ query, filters }: SearchResultsHeaderProps): ReactElement => {
	const { t } = useTranslation();
	const labeledFilters = useDiscussionFilterLabels(filters);

	return (
		<Stack gap='x20'>
			<Stack gap='x8'>
				<SearchTitle>
					{query ? (
						<Trans
							i18nKey='Search_results_for'
							values={{ query }}
							tOptions={{ interpolation: { escapeValue: true } }}
							shouldUnescape
							components={{ bold: <strong /> }}
						/>
					) : (
						t('Intelligent_Search_page_empty_state')
					)}
				</SearchTitle>
				<Text color='hint' fontScale='c1'>
					{t('Intelligent_Search_scope_all_rooms')}
				</Text>
			</Stack>
			{labeledFilters.length > 0 && (
				<ChipList>
					{labeledFilters.map((filter) => (
						<Chip key={filter.id}>{formatAppliedFilter(filter)}</Chip>
					))}
				</ChipList>
			)}
		</Stack>
	);
};

export default SearchResultsHeader;
