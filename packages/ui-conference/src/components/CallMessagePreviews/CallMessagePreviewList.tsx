import { Stack } from '@rocket.chat/fuselage';
import { useMergedRefsV2 } from '@rocket.chat/ui-client';
import type { ReactNode, Ref } from 'react';

import { useFocusHandoff } from '../../hooks/useFocusHandoff.js';

export type CallMessagePreviewListProps = {
	'aria-label': string;
	'children': ReactNode;
	/** Where the keyboard's focus goes when the list leaves with the focus inside it. */
	'onFocusLeave': () => void;
	'ref'?: Ref<HTMLElement>;
};

/** The chat messages previewed over the call, newest last. */
const CallMessagePreviewList = ({ children, onFocusLeave, ref, ...props }: CallMessagePreviewListProps) => {
	const focusHandoffRef = useFocusHandoff(onFocusLeave);
	const listRef = useMergedRefsV2(ref, focusHandoffRef);

	return (
		<Stack is='ul' gap='x8' ref={listRef} {...props}>
			{children}
		</Stack>
	);
};

export default CallMessagePreviewList;
