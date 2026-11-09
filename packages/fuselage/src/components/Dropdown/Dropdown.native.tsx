import type { ReactNode } from 'react';

import BottomSheet from '../../helpers/BottomSheet.native.js';

export type DropdownProps = {
	children: ReactNode;
	onDismiss?: () => void;
};

// The web Dropdown is mounted by its owner while open, so the sheet is open for as long as it is mounted
function Dropdown({ children, onDismiss }: DropdownProps) {
	return (
		<BottomSheet open onClose={() => onDismiss?.()}>
			{children}
		</BottomSheet>
	);
}

export default Dropdown;
