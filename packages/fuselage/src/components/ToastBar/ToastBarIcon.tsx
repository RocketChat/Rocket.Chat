import { useToastBarVariant } from './ToastBarContext.js';
import { cx } from '../../helpers/composeClassNames.js';
import { Icon } from '../Icon/index.js';
import ItemMedia, { type ItemMediaProps } from '../Item/ItemMedia.js';

const iconNames = {
	info: 'info',
	success: 'circle-check',
	error: 'ban',
} as const;

// The info icon takes the colour of the row
const iconColors = {
	info: undefined,
	success: 'status-font-on-success',
	error: 'status-font-on-danger',
} as const;

export type ToastBarIconProps = Omit<ItemMediaProps, 'variant' | 'children'>;

/**
 * The icon of the surface's variant, placed before the message.
 */
const ToastBarIcon = ({ className, ...props }: ToastBarIconProps) => {
	const variant = useToastBarVariant() ?? 'info';

	return (
		<ItemMedia {...props} variant='icon' className={cx(`rcx-toastbar__icon--${variant}`, className)}>
			<Icon size='x20' name={iconNames[variant]} color={iconColors[variant]} />
		</ItemMedia>
	);
};

export default ToastBarIcon;
