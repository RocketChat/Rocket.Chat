import { css } from '@rocket.chat/css-in-js';
import { Box } from '@rocket.chat/fuselage';
import type { CSSProperties, ReactNode, Ref } from 'react';
import { forwardRef } from 'react';

export type BubbleDateFrameProps = {
	visible: boolean;
	style?: CSSProperties;
	children: ReactNode;
};

const bubbleDateClassName = css`
	pointer-events: none;
	opacity: 0;
	transition: opacity 0.6s;
	&.bubble-visible {
		opacity: 1;
	}
`;

/**
 * Centers the floating date over the top of the message list, fading it in and out.
 */
const BubbleDateFrame = forwardRef(function BubbleDateFrame({ visible, style, children }: BubbleDateFrameProps, ref: Ref<HTMLElement>) {
	return (
		<Box ref={ref} position='relative' display='flex' justifyContent='center'>
			<Box className={[bubbleDateClassName, visible && 'bubble-visible']} style={style}>
				{children}
			</Box>
		</Box>
	);
});

export default BubbleDateFrame;
