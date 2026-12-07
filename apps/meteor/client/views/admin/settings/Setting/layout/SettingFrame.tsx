import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type SettingFrameProps = {
	className?: string;
	children: ReactNode;
};

/**
 * A setting's input with the notes under it; long values and ids wrap instead of overflowing.
 */
const SettingFrame = ({ className, children }: SettingFrameProps) => (
	<Box className={className} display='flex' flexDirection='column' gap='x8' wordBreak='break-word'>
		{children}
	</Box>
);

export default SettingFrame;
