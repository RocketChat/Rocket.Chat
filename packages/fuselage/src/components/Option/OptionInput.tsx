import { cx } from '../../helpers/composeClassNames.js';
import { ItemActions, type ItemActionsProps } from '../Item/index.js';
import { wrapText } from '../Item/wrapText.js';

export type OptionInputProps = Omit<ItemActionsProps, 'reveal' | 'justify'>;

const OptionInput = ({ className, children, ...props }: OptionInputProps) => (
	<ItemActions {...props} justify='end' className={cx('rcx-option__input', className)}>
		{wrapText(children)}
	</ItemActions>
);

export default OptionInput;
