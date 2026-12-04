import type { HTMLAttributes, RefAttributes } from 'react';

import { cx } from '../../../helpers/composeClassNames';
import { Box } from '../../Box';

export type MessageReactionsProps = HTMLAttributes<HTMLDivElement> & RefAttributes<HTMLDivElement>;

function MessageReactions({ className, ...props }: MessageReactionsProps) {
	return (
		<Box
			className={cx('rcx-message-reactions__container', className)}
			{...props}
			is='div'
			flexDirection='row'
			flexWrap='wrap'
			gap='x4'
			marginBlockStart='x4'
		/>
	);
}

export default MessageReactions;
