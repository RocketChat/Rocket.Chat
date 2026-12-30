import { css } from '@rocket.chat/css-in-js';
import { Box } from '@rocket.chat/fuselage';
import type { ReactNode, Ref } from 'react';
import { forwardRef } from 'react';

export type MessageDividerRowProps = {
	/** The divided message's timestamp, which the floating date reads. */
	'data-id': string | Date;
	/** The day the divider starts, as `YYYYMMDD`; only on day dividers. */
	'data-time'?: string;
	'children': ReactNode;
};

const dividerClassName = css`
	transition: opacity 0.2s ease-out;
`;

/**
 * The list item holding a day or unread divider between messages.
 */
const MessageDividerRow = forwardRef(function MessageDividerRow(props: MessageDividerRowProps, ref: Ref<HTMLElement>) {
	return <Box ref={ref} role='listitem' className={dividerClassName} {...props} />;
});

export default MessageDividerRow;
