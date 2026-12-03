import type { HTMLAttributes, RefAttributes } from 'react';

export type MessageToolbarWrapperProps = HTMLAttributes<HTMLDivElement> &
	RefAttributes<HTMLDivElement> & {
		/** Shows the toolbar. It stays hidden otherwise: the application decides when a message shows its toolbar. */
		visible?: boolean;
		/** Aligns the toolbar with the end edge of what it acts on, such as one file of a group, instead of leaving room for the read receipt. */
		flush?: boolean;
	};

function MessageToolbarWrapper({ className, visible, flush, ...props }: MessageToolbarWrapperProps) {
	return (
		<div
			className={[
				'rcx-message-toolbar__wrapper',
				visible && 'rcx-message-toolbar__wrapper--visible',
				flush && 'rcx-message-toolbar__wrapper--flush',
				className,
			]
				.filter(Boolean)
				.join(' ')}
			{...props}
		/>
	);
}

export default MessageToolbarWrapper;
