import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

import ContentColumn from '../../../../../components/ContentColumn';

type SecurityLabelsPageBodyProps = {
	children: ReactNode;
};

/**
 * The scrolling body of the Security labels tab, with its fields in a centred form column.
 */
const SecurityLabelsPageBody = ({ children }: SecurityLabelsPageBodyProps) => (
	<Box overflow='auto' paddingBlock='x24'>
		<ContentColumn>{children}</ContentColumn>
	</Box>
);

export default SecurityLabelsPageBody;
