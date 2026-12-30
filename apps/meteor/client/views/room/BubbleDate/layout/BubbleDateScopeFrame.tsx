import { Box } from '@rocket.chat/fuselage';
import type { ComponentProps, ReactNode } from 'react';

export type BubbleDateScopeFrameProps = {
	className?: ComponentProps<typeof Box>['className'];
	children: ReactNode;
};

/**
 * The element whose descendants the floating date can hide a day divider in.
 */
const BubbleDateScopeFrame = ({ className, children }: BubbleDateScopeFrameProps) => <Box className={className}>{children}</Box>;

export default BubbleDateScopeFrame;
