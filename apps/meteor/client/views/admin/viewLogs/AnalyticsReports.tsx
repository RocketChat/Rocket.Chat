import { Callout, Skeleton, Text } from '@rocket.chat/fuselage';
import { links } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import UsageDataBriefing from './layout/UsageDataBriefing';
import UsageDataPreview from './layout/UsageDataPreview';
import FillingColumn from '../../../components/FillingColumn';
import MarkdownText from '../../../components/MarkdownText';
import { useStatistics } from '../../hooks/useStatistics';

const AnalyticsReports = () => {
	const { t } = useTranslation();

	const { data, isLoading, isSuccess, isError } = useStatistics();

	return (
		<FillingColumn gap='x16'>
			<Callout title={t('Server_logs_access_has_changed_callout_title')}>
				<MarkdownText variant='inline' content={t('Server_logs_access_has_changed_callout_description', { docsUrl: links.go.logsDocs })} />
			</Callout>
			<UsageDataBriefing title={t('How_and_why_we_collect_usage_data')}>
				<Text is='p' fontScale='p1'>
					{t('Analytics_page_briefing_first_paragraph')}
				</Text>
				<Text is='p' fontScale='p1'>
					{t('Analytics_page_briefing_second_paragraph')}
				</Text>
			</UsageDataBriefing>
			<UsageDataPreview>
				{isSuccess && <pre>{JSON.stringify(data, null, '\t')}</pre>}
				{isError && t('Something_went_wrong_try_again_later')}
				{isLoading && Array.from({ length: 10 }).map((_, index) => <Skeleton key={index} />)}
			</UsageDataPreview>
		</FillingColumn>
	);
};

export default AnalyticsReports;
