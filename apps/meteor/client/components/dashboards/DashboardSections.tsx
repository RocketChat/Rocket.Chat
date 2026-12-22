import { Stack } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type DashboardSectionsProps = {
	/** The dashboard's filters, then its counters and charts. */
	children: ReactNode;
};

/**
 * The sections of a dashboard page, one under another.
 */
const DashboardSections = ({ children }: DashboardSectionsProps) => <Stack gap='x8'>{children}</Stack>;

export default DashboardSections;
