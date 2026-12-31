import { Modal } from 'react-native';

import type { OverlayContract } from './Overlay.contract';

export type OverlayProps = OverlayContract & {
	/** Shows the overlay, which it does unless told otherwise. One that stays mounted while it closes animates out. */
	open?: boolean;
	/** How the overlay comes and goes: at once unless stated. */
	animation?: 'fade' | 'slide';
	/** Called when the user goes back, with the button or the gesture of Android. */
	onDismiss?: () => void;
};

/** Renders its children above the page, out of the layout and the clipping of the place it is declared in. */
export const Overlay = ({ open = true, animation, onDismiss, children }: OverlayProps) => (
	<Modal visible={open} transparent animationType={animation} onRequestClose={() => onDismiss?.()}>
		{children}
	</Modal>
);
