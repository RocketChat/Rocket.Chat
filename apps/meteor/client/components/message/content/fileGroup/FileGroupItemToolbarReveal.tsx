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
		<div ref={ref} className={visible ? 'file-group-item-toolbar file-group-item-toolbar--visible' : 'file-group-item-toolbar'}>
			{children}
		</div>
	);
}

export default FileGroupItemToolbarReveal;
