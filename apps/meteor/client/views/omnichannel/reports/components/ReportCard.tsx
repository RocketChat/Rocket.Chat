import { Icon } from '@rocket.chat/fuselage';
import type { ComponentProps, ReactNode } from 'react';
import { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';

import DownloadDataButton from '../../../../components/dashboards/DownloadDataButton';
import PeriodSelector from '../../../../components/dashboards/PeriodSelector';
import ReportCardFrame from '../layout/ReportCardFrame';
import { ReportCardContent } from './ReportCardContent';

export type ReportCardProps = {
	id: string;
	title: string;
	children: ReactNode;
	periodSelectorProps: ComponentProps<typeof PeriodSelector>;
	downloadProps: ComponentProps<typeof DownloadDataButton>;
	isPending?: boolean;
	isDataFound?: boolean;
	minHeight?: number;
	subtitle?: string;
	emptyStateSubtitle?: string;
	isError?: boolean;
	onRetry?: () => void;
	chartHeight?: number;
};

export const ReportCard = forwardRef<HTMLElement, ReportCardProps>(function ReportCard(
	{ id, title, children, periodSelectorProps, downloadProps, isPending, isDataFound, subtitle, emptyStateSubtitle, isError, onRetry },
	ref,
) {
	const { t } = useTranslation();

	return (
		<ReportCardFrame
			ref={ref}
			id={id}
			title={title}
			subtitle={subtitle}
			isPending={isPending}
			actions={
				<>
					<PeriodSelector name='periodSelector' {...periodSelectorProps} />
					<DownloadDataButton {...downloadProps} title={t('Download_CSV')} size='medium' icon={<Icon name='download' size='x20' />} />
				</>
			}
		>
			<ReportCardContent isPending={isPending} isDataFound={isDataFound} isError={isError} onRetry={onRetry} subtitle={emptyStateSubtitle}>
				{children}
			</ReportCardContent>
		</ReportCardFrame>
	);
});
