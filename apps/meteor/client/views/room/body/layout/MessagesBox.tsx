import type { ReactNode, Ref } from 'react';
import { forwardRef } from 'react';

export type MessagesBoxProps = {
	children: ReactNode;
};

/**
 * The scrolling region of the room's messages, in the element the legacy room styles target.
 */
const MessagesBox = forwardRef(function MessagesBox({ children }: MessagesBoxProps, ref: Ref<HTMLDivElement>) {
	return (
		<div ref={ref} className='messages-box'>
			{children}
		</div>
	);
});

export default MessagesBox;
