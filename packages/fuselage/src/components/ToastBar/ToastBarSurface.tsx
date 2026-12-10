import { ToastBarContext, type ToastBarVariant } from './ToastBarContext.js';
import { cx } from '../../helpers/composeClassNames.js';
import Item, { type ItemProps } from '../Item/Item.js';
import { ItemSurfaceContext } from '../Item/ItemSurfaceContext.js';

export type ToastBarSurfaceProps = {
	/**
	 * The element to render. Use `li` when the toasts are a list.
	 */
	is?: 'div' | 'li';
	/**
	 * Draws the colored stripe, and picks the icon of `ToastBarIcon` and the announcement role of `ToastBarMessage`.
	 * Without it, the surface has no stripe.
	 */
	variant?: ToastBarVariant;
} & Omit<ItemProps, 'is' | 'selected' | 'disabled' | 'variant'>;

/**
 * The toast itself, composed from `ToastBar*` and `Item*` parts.
 */
const ToastBarSurface = ({
	is = 'div',
	variant,
	inset = 'md',
	insetBlock = 'lg',
	align = 'start',
	className,
	children,
	...props
}: ToastBarSurfaceProps) => (
	<ToastBarContext.Provider value={variant}>
		<ItemSurfaceContext.Provider value='toast'>
			<Item
				{...props}
				multiline
				is={is}
				inset={inset}
				insetBlock={insetBlock}
				align={align}
				className={cx('rcx-toastbar', variant && `rcx-toastbar--${variant}`, className)}
			>
				<ItemSurfaceContext.Provider value='none'>{children}</ItemSurfaceContext.Provider>
			</Item>
		</ItemSurfaceContext.Provider>
	</ToastBarContext.Provider>
);

export default ToastBarSurface;
