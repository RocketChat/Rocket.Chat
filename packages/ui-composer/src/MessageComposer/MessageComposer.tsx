import { css } from '@rocket.chat/css-in-js';
import { Box, Palette } from '@rocket.chat/fuselage';
import type { ElementType, HTMLAttributes, ReactNode } from 'react';
import { forwardRef } from 'react';

export type MessageComposerProps = Omit<HTMLAttributes<HTMLElement>, 'is'> & {
	children: ReactNode;
	is?: ElementType<any>;
	variant?: 'default' | 'error' | 'editing';
};

// The composer is framed like a text field, and shows the focus of the field it holds
const composerFrame = css`
	position: relative;
	align-items: flex-start;
	flex-grow: 1;
	min-width: 144px;
	vertical-align: baseline;
	word-break: break-all;
	outline: 0;
	cursor: default;
	border: 1px solid ${Palette.stroke['stroke-light']};
	border-radius: 4px;
	color: ${Palette.text['font-default']};

	&:hover {
		border-color: ${Palette.stroke['stroke-dark']};
	}

	&:focus,
	&:focus-within {
		border-color: ${Palette.stroke['stroke-highlight']};
		box-shadow: 0 0 0 2px ${Palette.shadow['shadow-highlight']};
	}

	&:active {
		border-color: ${Palette.stroke['stroke-dark']};
		box-shadow: none;
	}
`;

const MessageComposer = forwardRef<HTMLElement, MessageComposerProps>(function MessageComposer({ variant, className, ...props }, ref) {
	return (
		<Box
			className={[composerFrame, className].filter(Boolean)}
			marginBlockStart={2}
			backgroundColor={variant === 'editing' ? 'status-background-warning-2' : 'light'}
			fontScale='p2m'
			ref={ref}
			role='group'
			display='flex'
			flexDirection='column'
			overflow='hidden'
			padding={0}
			{...props}
		/>
	);
});

export default MessageComposer;
