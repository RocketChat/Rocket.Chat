import { MessageToolbarWrapper } from '@rocket.chat/fuselage';
import type { ReactNode, Ref } from 'react';

import './FileGroupItemToolbarReveal.css';

export const fileGroupItemScope = 'file-group-item-scope';

export const fileGroupItemHighlighted = 'file-group-item-highlighted';

export type FileGroupItemToolbarRevealProps = {
	children?: ReactNode;
	ref?: Ref<HTMLDivElement>;
	visible?: boolean;
};

function FileGroupItemToolbarReveal({ children, ref, visible }: FileGroupItemToolbarRevealProps) {
	return (
		<MessageToolbarWrapper ref={ref} visible={visible} className={visible ? undefined : 'file-group-item-toolbar-reveal'}>
			{children}
		</MessageToolbarWrapper>
	);
}

export default FileGroupItemToolbarReveal;
