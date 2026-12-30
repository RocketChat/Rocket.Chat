import { css } from '@rocket.chat/css-in-js';
import { Box } from '@rocket.chat/fuselage';
import { isTruthy } from '@rocket.chat/tools';
import type { ReactNode } from 'react';

export type JumpToRecentFrameProps = {
	visible: boolean;
	children: ReactNode;
};

const buttonStyle = css`
	position: absolute;
	z-index: 2;
	bottom: 8px;
	left: 50%;
	user-select: none;
	transform: translate(-50%, 0);
	transition:
		transform 0.5s linear,
		visibility 0s;

	&.not {
		visibility: hidden;
		transform: translate(-50%, 150%);
		transition:
			transform 0.5s linear,
			visibility 0s linear 0.5s;
	}

	@media (prefers-reduced-motion: reduce) {
		transition: none;

		&.not {
			transition: none;
		}
	}
`;

/**
 * Floats a jump button at the bottom of the message list, sliding it out of view while it isn't needed.
 */
const JumpToRecentFrame = ({ visible, children }: JumpToRecentFrameProps) => (
	<Box className={[buttonStyle, !visible && 'not'].filter(isTruthy)}>{children}</Box>
);

export default JumpToRecentFrame;
