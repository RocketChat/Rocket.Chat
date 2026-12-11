import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type SecurityLogsFiltersProps = {
	/** The date range field, which takes the remaining width. */
	range: ReactNode;
	/** The setting field. */
	setting: ReactNode;
	/** The buttons that clear and apply the filters, level with the fields' inputs. */
	actions: ReactNode;
};

/**
 * The filters above the settings changes log: a date range, a setting, and the buttons that apply them, wrapping when the row is too narrow.
 */
const SecurityLogsFilters = ({ range, setting, actions }: SecurityLogsFiltersProps) => (
	<Box marginBlock='x16' display='flex' flexWrap='wrap' alignItems='flex-end' gap='x8'>
		<Box flexGrow={1}>{range}</Box>
		<Box width='x300' flexShrink={0}>
			{setting}
		</Box>
		{actions}
	</Box>
);

export default SecurityLogsFilters;
