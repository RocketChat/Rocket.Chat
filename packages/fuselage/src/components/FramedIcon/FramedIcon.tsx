import type { FramedIconContract } from './FramedIcon.contract';
import type { WebProps } from '../../types/WebAttributes';
import type { IconProps } from '../Icon';

export type { FramedIconContract } from './FramedIcon.contract';

/** The contract as the web renderer takes it, with the web attributes of an Icon. */
export type FramedIconProps = WebProps<FramedIconContract, HTMLElement> &
	Pick<IconProps, 'title' | 'onClick' | 'onKeyDown' | 'onMouseEnter'>;

export { default } from './FramedIcon.web';
