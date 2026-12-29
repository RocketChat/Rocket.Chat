import type { AllHTMLAttributes, HTMLAttributes, ReactNode } from 'react';

import type { ElementProps } from '../../types/ElementProps.js';

// Kept out of the frame modules: they name no DOM type
export type CardProps = {
	horizontal?: boolean;
	hero?: boolean;
	clickable?: boolean;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'>;

export type CardBodyProps = {
	flexDirection?: 'row' | 'column';
	height?: 'full';
	children: ReactNode;
} & ElementProps<HTMLDivElement>;

export type CardColProps = {
	children: ReactNode;
} & AllHTMLAttributes<HTMLElement>;

export type CardControlsProps = HTMLAttributes<HTMLDivElement>;

export type CardHeaderProps = {
	children: ReactNode;
} & AllHTMLAttributes<HTMLElement>;

export type CardRowProps = {
	children: ReactNode;
} & AllHTMLAttributes<HTMLElement>;
