import { Stack } from '@rocket.chat/fuselage';
import type { FocusEventHandler, PointerEventHandler, ReactNode } from 'react';

export type CallMessagePreviewListProps = {
	'aria-label': string;
	'children': ReactNode;
	'onPointerEnter'?: PointerEventHandler<HTMLElement>;
	'onPointerLeave'?: PointerEventHandler<HTMLElement>;
	'onFocus'?: FocusEventHandler<HTMLElement>;
	'onBlur'?: FocusEventHandler<HTMLElement>;
};

/** The chat messages previewed over the call, newest last. */
const CallMessagePreviewList = ({ children, ...props }: CallMessagePreviewListProps) => (
	<Stack is='ul' gap='x8' {...props}>
		{children}
	</Stack>
);

export default CallMessagePreviewList;
