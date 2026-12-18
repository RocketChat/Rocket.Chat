import type { ReactNode } from 'react';

import { ReportCardLoadingState } from '../layout/ReportCardLoadingState';
import { ReportCardEmptyState } from './ReportCardEmptyState';
import { ReportCardErrorState } from './ReportCardErrorState';

export type ReportCardContentProps = {
	isPending?: boolean;
	isError?: boolean;
	isDataFound?: boolean;
	subtitle?: string;
	onRetry?: () => void;
	children: ReactNode;
};
export const ReportCardContent = ({ isPending, isError, isDataFound, subtitle, onRetry, children }: ReportCardContentProps) => {
	if (isPending) {
		return <ReportCardLoadingState />;
	}
	if (isError) {
		return <ReportCardErrorState onRetry={onRetry} />;
	}
	if (!isDataFound) {
		return <ReportCardEmptyState subtitle={subtitle} />;
	}
	return children;
};
