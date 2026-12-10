import { AI_LICENSE_MODULE, MAX_SEARCH_ANSWER_MESSAGES } from '@rocket.chat/ai-search';
import { Button, ButtonGroup, Callout, Skeleton, Stack } from '@rocket.chat/fuselage';
import {
	GenericNoResults,
	Page,
	PageScrollableContentWithShadow,
	useDocumentTitle,
	useFeaturePreview,
	useHasLicenseModule,
} from '@rocket.chat/ui-client';
import { useSearchParameter, useSetting } from '@rocket.chat/ui-contexts';
import type { ReactElement } from 'react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import SearchAnswerPanel from './SearchAnswerPanel';
import SearchResultsHeader from './SearchResultsHeader';
import SearchSourceResult from './SearchSourceResult';
import { useAISearchAnswer } from './hooks/useAISearchAnswer';
import { useAISearchResults } from './hooks/useAISearchResults';
import AISearchErrorCallout from '../../components/AISearchErrorCallout';
import ContentColumn from '../../components/ContentColumn';
import ResultsLiveRegion from '../../components/ResultsLiveRegion';

const getSearchCalloutFlags = ({
	hasIntelligentSearchLicense,
	aiSearchFeatureEnabled,
	intelligentSearchEnabled,
	canUseAISearch,
	meta,
	searchError,
}: {
	hasIntelligentSearchLicense: ReturnType<typeof useHasLicenseModule>['data'];
	aiSearchFeatureEnabled: boolean;
	intelligentSearchEnabled: boolean;
	canUseAISearch: boolean;
	meta: ReturnType<typeof useAISearchResults>['meta'];
	searchError: ReturnType<typeof useAISearchResults>['error'];
}) => {
	const showUpsell = hasIntelligentSearchLicense === false;
	const showFeatureDisabled = Boolean(hasIntelligentSearchLicense && !aiSearchFeatureEnabled);
	const showSearchDisabled = canUseAISearch && !intelligentSearchEnabled;
	const showNotConfigured = Boolean(canUseAISearch && intelligentSearchEnabled && meta && !meta.intelligentSearchConfigured);
	const showCallouts = showUpsell || showFeatureDisabled || showSearchDisabled || showNotConfigured || !!searchError;

	return { showUpsell, showFeatureDisabled, showSearchDisabled, showNotConfigured, showCallouts };
};

const SearchPage = (): ReactElement => {
	const { t } = useTranslation();
	useDocumentTitle(t('Intelligent_Search'));
	const queryParam = useSearchParameter('q') ?? '';
	const aiSearchFeatureEnabled = useFeaturePreview('aiSearch');
	const intelligentSearchEnabled = useSetting('AI_Intelligent_Search_Enabled', false);
	const { data: hasIntelligentSearchLicense } = useHasLicenseModule(AI_LICENSE_MODULE);
	const canUseAISearch = Boolean(hasIntelligentSearchLicense && aiSearchFeatureEnabled);
	const {
		query: debouncedQuery,
		filters,
		intelligent,
		meta,
		hasMoreResults,
		loadMore,
		isLoading,
		isPlaceholderData,
		error: searchError,
		refetch: refetchResults,
	} = useAISearchResults(queryParam, canUseAISearch && intelligentSearchEnabled);
	const answerMessages = useMemo(
		() =>
			intelligent.slice(0, MAX_SEARCH_ANSWER_MESSAGES).map((item) => ({
				_id: item.msgId || item._id,
				score: item.score,
			})),
		[intelligent],
	);

	const { showUpsell, showFeatureDisabled, showSearchDisabled, showNotConfigured, showCallouts } = getSearchCalloutFlags({
		hasIntelligentSearchLicense,
		aiSearchFeatureEnabled,
		intelligentSearchEnabled,
		canUseAISearch,
		meta,
		searchError,
	});

	const canGenerateAnswer = Boolean(meta?.answerGenerationConfigured && !isPlaceholderData && debouncedQuery && intelligent.length > 0);
	const answerResult = useAISearchAnswer(debouncedQuery, answerMessages, canGenerateAnswer);
	const answerEmptyReason = useMemo(() => {
		if (!debouncedQuery) {
			return t('Search_AI_answer_start_from_top_bar');
		}

		if (isLoading) {
			return t('Search_AI_answer_waiting_for_sources');
		}

		if (searchError) {
			return t('Search_AI_answer_sources_error');
		}

		if (!intelligent.length) {
			return t('Search_AI_answer_no_sources');
		}

		if (!meta?.answerGenerationConfigured) {
			return t('Search_AI_answer_disabled');
		}

		return t('Search_AI_answer_ready');
	}, [debouncedQuery, intelligent.length, isLoading, meta?.answerGenerationConfigured, searchError, t]);

	return (
		<Page background='tint'>
			<PageScrollableContentWithShadow padding={24}>
				<ContentColumn size='reading'>
					<Stack gap='x40'>
						<SearchResultsHeader query={debouncedQuery} filters={filters} />
						{(showCallouts || debouncedQuery) && (
							<Stack gap='x16'>
								{showUpsell && (
									<Callout type='info' icon='stars' title={t('Intelligent_Search_upsell_title')}>
										{t('Intelligent_Search_upsell_description')}
									</Callout>
								)}
								{showFeatureDisabled && (
									<Callout type='warning' icon='warning' title={t('AI_Search_feature_disabled_title')}>
										{t('AI_Search_feature_disabled_description')}
									</Callout>
								)}
								{showSearchDisabled && (
									<Callout type='warning' icon='warning' title={t('Intelligent_Search_disabled_title')}>
										{t('Intelligent_Search_disabled_description')}
									</Callout>
								)}
								{showNotConfigured && <AISearchErrorCallout role='alert' notConfigured />}
								{searchError && <AISearchErrorCallout role='alert' error={searchError} onRetry={() => void refetchResults()} />}
								{debouncedQuery && (
									<SearchAnswerPanel
										answer={answerResult.data?.answer}
										provider={answerResult.data?.provider}
										isLoading={answerResult.isFetching}
										error={answerResult.error}
										disabled={!canGenerateAnswer}
										emptyReason={answerEmptyReason}
										onRetry={() => void answerResult.refetch()}
									/>
								)}
							</Stack>
						)}
						<Stack gap='x20'>
							<ResultsLiveRegion shouldAnnounce={false} itemCount={intelligent.length} isLoading={isLoading} />
							{isLoading && (
								<Stack aria-busy='true'>
									<Skeleton width='100%' />
									<Skeleton width='100%' />
									<Skeleton width='100%' />
								</Stack>
							)}
							{debouncedQuery && !isLoading && !searchError && intelligent.length === 0 && <GenericNoResults />}
							<Stack role='list' aria-label={t('Sources')}>
								{intelligent.map((item) => (
									<SearchSourceResult key={item._id} item={item} />
								))}
							</Stack>
							{hasMoreResults && (
								<ButtonGroup>
									<Button onClick={loadMore}>{t('Show_more_messages')}</Button>
								</ButtonGroup>
							)}
						</Stack>
					</Stack>
				</ContentColumn>
			</PageScrollableContentWithShadow>
		</Page>
	);
};

export default SearchPage;
