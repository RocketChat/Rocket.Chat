import type { ComponentChildren } from 'preact';
import type { CSSProperties } from 'preact/compat';
import { memo } from 'preact/compat';

import { createClassName } from '../../../helpers/createClassName';
import styles from './styles.module.scss';

export type MessageBubbleProps = {
	inverse?: boolean;
	nude?: boolean;
	quoted?: boolean;
	className?: string;
	style?: CSSProperties;
	system?: boolean;
	children?: ComponentChildren;
};

export const MessageBubble = memo(({ inverse, nude, quoted, className, style = {}, children, system = false }: MessageBubbleProps) => (
	<div
		data-qa='message-bubble'
		className={createClassName(styles, 'message-bubble', { inverse, nude, quoted, system }, [className])}
		style={style}
	>
		<div className={createClassName(styles, 'message-bubble__inner')}>{children}</div>
	</div>
));
