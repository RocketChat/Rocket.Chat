import type { Keys as IconName } from '@rocket.chat/icons';
import type { AllHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';

import { Box } from '../Box';
import { BubbleButton } from './BubbleButton';
import { BubbleItem } from './BubbleItem';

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

const Bubble = ({
	secondary,
	children,
	onClick,
	icon,
	onDismiss,
	small: _small,
	contentProps,
	dismissProps,
	className: _className,
	...props
}: BubbleProps) => (
	<Box {...props} flexDirection='row' alignItems='center' borderRadius='full'>
		{onClick ? (
			<BubbleButton onClick={onClick} secondary={secondary} icon={icon} label={children} {...contentProps} />
		) : (
			<BubbleItem secondary={secondary} icon={icon} label={children} {...contentProps} />
		)}
		{onDismiss && (
			<BubbleButton
				onClick={onDismiss}
				secondary={secondary}
				icon='cross-small'
				// oxlint-disable-next-line typescript/no-base-to-string -- children is text when dismissed
				{...{ 'aria-label': `Dismiss ${String(children)}`, ...dismissProps }}
			/>
		)}
	</Box>
);

export default Bubble;
