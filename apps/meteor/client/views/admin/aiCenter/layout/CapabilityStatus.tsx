import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type CapabilityStatusProps = {
	children: ReactNode;
};

/**
 * A capability card's status, at the far end of the card header.
 */
const CapabilityStatus = ({ children }: CapabilityStatusProps) => <Box marginInlineStart='auto'>{children}</Box>;

export default CapabilityStatus;
