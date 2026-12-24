import { Skeleton } from '@rocket.chat/fuselage';
import { ExternalLink } from '@rocket.chat/ui-client';
import { Trans, useTranslation } from 'react-i18next';

import FeatureUsageCardBody from '../../../layout/FeatureUsageCardBody';
import { PRICING_LINK } from '../../../utils/links';
import type { CardProps } from '../../FeatureUsageCard';
import FeatureUsageCard from '../../FeatureUsageCard';
import UpgradeButton from '../../UpgradeButton';
import AppsUsageCardSection from './AppsUsageCardSection';

// Magic numbers
const marketplaceAppsMaxCountFallback = 5;
const privateAppsMaxCountFallback = 0;
const defaultWarningThreshold = 80;

export type AppsUsageCardProps = {
	privateAppsLimit?: { value?: number; max: number };
	marketplaceAppsLimit?: { value?: number; max: number };
};

const AppsUsageCard = ({ privateAppsLimit, marketplaceAppsLimit }: AppsUsageCardProps) => {
	const { t } = useTranslation();

	if (!privateAppsLimit || !marketplaceAppsLimit) {
		return (
			<FeatureUsageCard card={{ title: t('Apps') }}>
				<div role='status' aria-busy={true} aria-label={t('Loading')}>
					<FeatureUsageCardBody justifyContent='flex-start'>
						<Skeleton variant='rect' width='x112' height='x224' role='presentation' />
					</FeatureUsageCardBody>
				</div>
			</FeatureUsageCard>
		);
	}

	const marketplaceAppsCount = marketplaceAppsLimit?.value || 0;
	const marketplaceAppsMaxCount = marketplaceAppsLimit?.max || marketplaceAppsMaxCountFallback;
	const marketplaceAppsPercentage = Math.round((marketplaceAppsCount / marketplaceAppsMaxCount) * 100) || 0;
	const marketplaceAppsAboveWarning = marketplaceAppsPercentage >= defaultWarningThreshold;

	const privateAppsCount = privateAppsLimit?.value || 0;
	const privateAppsMaxCount = privateAppsLimit?.max || privateAppsMaxCountFallback;

	const card: CardProps = {
		title: t('Apps'),
		infoText: (
			<Trans
				i18nKey='Apps_InfoText_limited'
				values={{ marketplaceAppsMaxCount }}
				components={{ 1: <ExternalLink to={PRICING_LINK}>premium plans</ExternalLink> }}
			/>
		),

		...(marketplaceAppsAboveWarning && {
			upgradeButton: (
				<UpgradeButton target='app-usage-card' action='upgrade' size='small'>
					{t('Upgrade')}
				</UpgradeButton>
			),
		}),
	};

	return (
		<FeatureUsageCard card={card}>
			<FeatureUsageCardBody justifyContent='flex-start'>
				<AppsUsageCardSection
					title={t('Marketplace_apps')}
					appsCount={marketplaceAppsCount}
					appsMaxCount={marketplaceAppsMaxCount}
					warningThreshold={defaultWarningThreshold}
				/>

				<AppsUsageCardSection
					title={t('Private_apps')}
					tip={privateAppsMaxCount === 0 ? t('Private_apps_premium_message') : undefined}
					appsCount={privateAppsCount}
					appsMaxCount={privateAppsMaxCount}
					warningThreshold={defaultWarningThreshold}
				/>
			</FeatureUsageCardBody>
		</FeatureUsageCard>
	);
};

export default AppsUsageCard;
