import { Box, ProgressBar } from '@rocket.chat/fuselage';

import { numberFormat } from '../../../../../lib/utils/stringUtils';

type ImportProgressProps = {
	percentage: number;
};

/**
 * An import's progress bar with its percentage beside it.
 */
const ImportProgress = ({ percentage }: ImportProgressProps) => (
	<Box display='flex' justifyContent='center' fontScale='p2'>
		<ProgressBar percentage={percentage} />
		<Box is='span' marginInlineStart='x24'>
			{numberFormat(percentage, 0)}%
		</Box>
	</Box>
);

export default ImportProgress;
