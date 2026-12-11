import { css } from '@rocket.chat/css-in-js';
import { Palette } from '@rocket.chat/fuselage';

/**
 * What the marketplace filter anchors share with a text field: one line that never wraps, and the focus ring.
 */
export const dropDownAnchorStyle = css`
	position: relative;
	width: 0;
	min-height: 40px;
	padding-block: 8px;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
	word-break: break-all;
	vertical-align: baseline;
	outline: 0;

	&:focus,
	&:focus-within {
		box-shadow: 0 0 0 2px ${Palette.shadow['shadow-highlight']};
	}

	&:active {
		box-shadow: none;
	}
`;
