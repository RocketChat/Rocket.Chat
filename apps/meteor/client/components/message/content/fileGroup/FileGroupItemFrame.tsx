import { css } from '@rocket.chat/css-in-js';
import { Box, Palette } from '@rocket.chat/fuselage';
import type { ComponentPropsWithoutRef } from 'react';

import { fileGroupItemScope } from './FileGroupItemToolbarReveal';

const frame = css`
	position: relative;
	border-radius: 4px;
	transition: background-color 0.2s ease-out;
`;

const tile = css`
	min-width: 0;
	overflow: hidden;
	border: 1px solid ${Palette.stroke['stroke-extra-light']};
	background: ${Palette.surface['surface-tint']};

	& img,
	& video {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	& > .gallery-item {
		display: block;
		width: 100%;
		height: 100%;
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
	}

	& > .gallery-item:focus-visible {
		outline: 2px solid ${Palette.stroke['stroke-highlight']};
		outline-offset: -2px;
	}
`;

const highlighted = css`
	background: ${Palette.status['status-background-warning-2']};
	outline: 2px solid ${Palette.stroke['stroke-highlight']};
`;

export type FileGroupItemFrameProps = {
	variant: 'tile' | 'row';
	aspectRatio?: number;
	maxWidth?: number;
	highlighted?: boolean;
} & Omit<ComponentPropsWithoutRef<'div'>, 'color' | 'is'>;

const FileGroupItemFrame = ({
	variant,
	aspectRatio = 1,
	maxWidth,
	highlighted: isHighlighted,
	className,
	style,
	...props
}: FileGroupItemFrameProps) => (
	<Box
		role='listitem'
		className={[fileGroupItemScope, frame, variant === 'tile' && tile, isHighlighted && highlighted, className]}
		style={variant === 'tile' ? { flex: `${aspectRatio} 1 0%`, aspectRatio, maxWidth, ...style } : style}
		{...props}
	/>
);

export default FileGroupItemFrame;
