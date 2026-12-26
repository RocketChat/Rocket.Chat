import type { ReactNode } from 'react';

import { Overlay, Pressable, ScrollArea, styled, View } from '../primitives';

type BottomSheetProps = {
	open: boolean;
	onClose: () => void;
	children?: ReactNode;
};

const ScreenFrame = styled(View, {
	flex: 1,
	justifyContent: 'flex-end',
});

const BackdropFrame = styled(View, {
	position: 'absolute',
	inset: 0,
	backgroundColor: 'rcx-surface-overlay',
});

const SheetFrame = styled(View, {
	maxHeight: '60%',
	borderTopLeftRadius: 'large',
	borderTopRightRadius: 'large',
	backgroundColor: 'rcx-surface-light',
	overflow: 'hidden',
});

/** The native stand-in for the web overlays: a sheet at the bottom of the screen, dismissed by its backdrop. */
function BottomSheet({ open, onClose, children }: BottomSheetProps) {
	return (
		<Overlay open={open} animation='slide' onDismiss={onClose}>
			<ScreenFrame>
				<Pressable press={{ 'aria-label': 'Close', 'onPress': onClose }} frame>
					<BackdropFrame />
				</Pressable>
				<SheetFrame role='dialog' aria-modal>
					<ScrollArea>{children}</ScrollArea>
				</SheetFrame>
			</ScreenFrame>
		</Overlay>
	);
}

export default BottomSheet;
