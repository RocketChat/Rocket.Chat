import { MessageToolbarWrapper } from '@rocket.chat/fuselage';
import type { ReactNode, Ref } from 'react';

import './FileGroupItemToolbarReveal.css';

export const fileGroupItemScope = 'file-group-item-scope';

export type FileGroupItemToolbarRevealProps = {
	children?: ReactNode;
	ref?: Ref<HTMLDivElement>;
	visible?: boolean;
};

function FileGroupItemToolbarReveal({ children, ref, visible }: FileGroupItemToolbarRevealProps) {
	return (
		<MessageToolbarWrapper ref={ref} visible={visible} flush className={visible ? undefined : 'file-group-item-toolbar-reveal'}>
			{children}
		</MessageToolbarWrapper>
	);
}

export default FileGroupItemToolbarReveal;
