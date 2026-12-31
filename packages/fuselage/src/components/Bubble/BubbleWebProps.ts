import type { Keys as IconName } from '@rocket.chat/icons';
import type { AllHTMLAttributes, ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';

// Kept out of the frame modules: they name no DOM type
export type BubbleProps = {
	secondary?: boolean;
	children: ReactNode;
	small?: boolean;
	onClick?: () => void;
	icon?: IconName;
	onDismiss?: () => void;
	contentProps?: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'>;
	dismissProps?: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'>;
} & Omit<AllHTMLAttributes<HTMLDivElement>, 'onClick'>;

export type BubbleButtonProps = {
	onClick: () => void;
	label?: ReactNode;
	secondary?: boolean;
	icon?: IconName;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'>;

export type BubbleItemProps = {
	label?: ReactNode;
	secondary?: boolean;
	icon?: IconName;
} & HTMLAttributes<HTMLSpanElement>;
