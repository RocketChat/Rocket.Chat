import type { HTMLAttributes, ReactNode } from 'react';

import { Box } from '../Box';

export type MessageHighlightProps = {
	clickable?: boolean;
	variant?: 'critical' | 'relevant' | 'other' | 'link';
	className?: string;
	children: ReactNode;
	title?: string;
} & HTMLAttributes<HTMLElement>;

const variantColors: Record<string, string> = {
	critical: 'danger',
	relevant: 'warning',
	link: 'info',
	other: 'secondary-info',
};

function MessageHighlight({ variant = 'other', className: _className, clickable: _clickable, ...props }: MessageHighlightProps) {
	return <Box is='span' {...props} color={variantColors[variant] ?? 'secondary-info'} fontWeight={700} />;
}

export default MessageHighlight;
