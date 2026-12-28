import { css } from '@rocket.chat/css-in-js';
import { Box } from '@rocket.chat/fuselage';
import zIndex from '@rocket.chat/fuselage-tokens/dist/zIndex.json';
import type { ReactNode } from 'react';

const navMobileStyle = css`
	position: absolute;
	z-index: ${zIndex.overlay};
	user-select: none;
	transform: translate3d(-100%, 0, 0);
	-webkit-tap-highlight-color: rgba(0, 0, 0, 0);
	-webkit-user-drag: none;
	touch-action: pan-y;
	will-change: transform;

	.rtl & {
		transform: translate3d(200%, 0, 0);

		&.opened {
			box-shadow: rgba(0, 0, 0, 0.3) 0px 0px 15px 1px;
			transform: translate3d(0px, 0px, 0px);
		}
	}
`;

const navRegionStyle = css`
	position: relative;
	z-index: 2;
	display: flex;
	height: 100%;
	user-select: none;
	transition: transform 0.3s;

	&.opened {
		box-shadow: rgba(0, 0, 0, 0.3) 0px 0px 15px 1px;
		transform: translate3d(0px, 0px, 0px);
	}

	.hidden-visibility {
		visibility: hidden;
	}
`;

export type NavigationRegionFrameProps = {
	id: string;
	/** Lays the region over the content, sliding in from the side, as on tablets and phones. */
	overlay: boolean;
	/** The overlaid region is slid in. */
	opened: boolean;
	children: ReactNode;
};

/**
 * The region that holds the sidebar and the side panel, next to the main content or slid over it.
 */
const NavigationRegionFrame = ({ id, overlay, opened, children }: NavigationRegionFrameProps) => (
	<Box id={id} className={[navRegionStyle, opened && 'opened', overlay && navMobileStyle].filter(Boolean)}>
		{children}
	</Box>
);

export default NavigationRegionFrame;
