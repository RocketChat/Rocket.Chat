import { type ReactNode, useId } from 'react';

import ToastBarClose from './ToastBarClose.js';
import ToastBarIcon from './ToastBarIcon.js';
import ToastBarMessage from './ToastBarMessage.js';
import ToastBarProgress from './ToastBarProgress.js';
import ToastBarSurface, { type ToastBarSurfaceProps } from './ToastBarSurface.js';

export type ToastBarProps = {
	variant?: 'info' | 'success' | 'error';
	className?: string;
	children?: ReactNode;
	time?: number;
	isPaused?: boolean;
	id?: string;
	onClose?: (id: string) => void;
	buttonLabel?: string;
} & Omit<ToastBarSurfaceProps, 'variant' | 'children' | 'id' | 'className'>;

/**
 * Shows alerts in a toast component.
 */
function ToastBar({ children, variant = 'info', time = 5, isPaused, id, onClose, buttonLabel = 'Dismiss alert', ...props }: ToastBarProps) {
	const uniqueId = useId();
	const toastId = id || uniqueId;

	return (
		<ToastBarSurface {...props} variant={variant} id={id}>
			<ToastBarIcon />
			<ToastBarMessage>{children}</ToastBarMessage>
			{onClose && <ToastBarClose label={buttonLabel} onClose={() => onClose(toastId)} />}
			<ToastBarProgress time={time} paused={isPaused} />
		</ToastBarSurface>
	);
}

export default ToastBar;
