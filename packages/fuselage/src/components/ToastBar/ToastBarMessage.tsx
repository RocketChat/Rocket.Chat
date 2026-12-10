import { useToastBarVariant } from './ToastBarContext.js';
import ItemContent, { type ItemContentProps } from '../Item/ItemContent.js';
import { wrapText } from '../Item/wrapText.js';

export type ToastBarMessageProps = ItemContentProps;

/**
 * The toast's content, announced politely, or assertively on an `error` surface.
 */
const ToastBarMessage = ({ children, ...props }: ToastBarMessageProps) => {
	const variant = useToastBarVariant();

	return (
		<ItemContent role={variant === 'error' ? 'alert' : 'status'} {...props}>
			{wrapText(children)}
		</ItemContent>
	);
};

export default ToastBarMessage;
