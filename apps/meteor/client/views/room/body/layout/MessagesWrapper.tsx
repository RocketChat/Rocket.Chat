import { isTruthy } from '@rocket.chat/tools';
import type { ReactNode } from 'react';

export type MessagesWrapperProps = {
	hasMoreNextMessages?: boolean;
	hideUsernames?: boolean;
	hideAvatars?: boolean;
	children: ReactNode;
};

/**
 * Wraps the message list in the element the legacy room styles read the display preferences from.
 */
const MessagesWrapper = ({ hasMoreNextMessages, hideUsernames, hideAvatars, children }: MessagesWrapperProps) => (
	<div
		className={['wrapper', hasMoreNextMessages && 'has-more-next', hideUsernames && 'hide-usernames', hideAvatars && 'hide-avatar']
			.filter(isTruthy)
			.join(' ')}
	>
		{children}
	</div>
);

export default MessagesWrapper;
