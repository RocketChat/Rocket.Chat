import { AI_LICENSE_MODULE } from '@rocket.chat/ai-search';
import { Button, Callout, CardGrid, Stack, Tag, Text } from '@rocket.chat/fuselage';
import { Page, PageHeader, PageScrollableContentWithShadow, PageSkeleton, useHasLicenseModule } from '@rocket.chat/ui-client';
import { useRouter, useSetting } from '@rocket.chat/ui-contexts';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import AICenterCapabilityCard from './layout/AICenterCapabilityCard';

const AICenterOverview = (): ReactElement => {
	const { t } = useTranslation();
	const router = useRouter();
	const { data: hasAILicense, isPending } = useHasLicenseModule(AI_LICENSE_MODULE);
	const intelligentSearchEnabled = useSetting('AI_Intelligent_Search_Enabled', false);
	const mcpEnabled = useSetting('MCP_Enabled', false);
	const searchSettingsHref = router.buildRoutePath({ name: 'admin-ai-center', params: { section: 'search' } });
	const llmSettingsHref = router.buildRoutePath({ name: 'admin-ai-center', params: { section: 'llm-providers' } });
	const mcpSettingsHref = router.buildRoutePath({ name: 'admin-ai-center', params: { section: 'mcp' } });
	const subscriptionHref = router.buildRoutePath({ name: 'subscription' });

	if (isPending) {
		return <PageSkeleton />;
	}

	let aiSearchStatus: ReactNode;
	let llmProviderStatus: ReactNode;
	let mcpStatus: ReactNode;
	if (hasAILicense === false) {
		aiSearchStatus = <Tag variant='danger'>{t('Locked')}</Tag>;
		llmProviderStatus = <Tag variant='danger'>{t('Locked')}</Tag>;
		mcpStatus = <Tag variant='danger'>{t('Locked')}</Tag>;
	} else if (hasAILicense) {
		aiSearchStatus = intelligentSearchEnabled ? <Tag variant='primary'>{t('Enabled')}</Tag> : <Tag>{t('Disabled')}</Tag>;
		llmProviderStatus = <Tag>{t('Available')}</Tag>;
		mcpStatus = mcpEnabled ? <Tag variant='primary'>{t('Enabled')}</Tag> : <Tag>{t('Disabled')}</Tag>;
	}

	return (
		<Page background='tint'>
			<PageHeader title={t('AI_Center')} />
			<PageScrollableContentWithShadow padding={24}>
				<Stack gap='x24'>
					{hasAILicense === false && (
						<Callout type='info' icon='stars' title={t('AI_Center_license_required_title')}>
							<Stack gap='x12' align='start'>
								<Text is='p'>{t('AI_Center_license_required_description')}</Text>
								<Button is='a' href={subscriptionHref} size='small'>
									{t('View_options')}
								</Button>
							</Stack>
						</Callout>
					)}
					<Stack gap='x16'>
						<Text is='h2' fontScale='h3'>
							{t('Capabilities')}
						</Text>
						<CardGrid breakpoints={{ xs: 4, sm: 4, md: 6, lg: 6, xl: 6 }}>
							<AICenterCapabilityCard
								icon='stars'
								title={t('Intelligent_Search')}
								description={t('AI_Center_Intelligent_Search_card_description')}
								status={aiSearchStatus}
								actionLabel={t('Configure')}
								href={searchSettingsHref}
							/>
							<AICenterCapabilityCard
								icon='smart'
								title={t('AI_Center_LLM_Providers')}
								description={t('AI_Center_LLM_Providers_card_description')}
								status={llmProviderStatus}
								actionLabel={t('Manage')}
								href={llmSettingsHref}
							/>
							<AICenterCapabilityCard
								icon='link'
								title={t('MCP')}
								description={t('AI_Center_MCP_card_description')}
								status={mcpStatus}
								actionLabel={t('Configure')}
								href={mcpSettingsHref}
							/>
						</CardGrid>
					</Stack>
				</Stack>
			</PageScrollableContentWithShadow>
		</Page>
	);
};

export default AICenterOverview;
