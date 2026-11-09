import { IconButton } from '../Button/index.js';
import ItemActions, { type ItemActionsProps } from '../Item/ItemActions.js';

export type ToastBarCloseProps = {
	/**
	 * The accessible name of the button.
	 */
	label?: string;
	onClose: () => void;
} & Omit<ItemActionsProps, 'children'>;

/**
 * The button that dismisses the toast, after the message.
 */
const ToastBarClose = ({ label = 'Dismiss alert', onClose, ...props }: ToastBarCloseProps) => (
	<ItemActions {...props}>
		<IconButton size='mini' icon='cross' aria-label={label} onClick={onClose} />
	</ItemActions>
);

export default ToastBarClose;
