import type { FramedIconContract } from './FramedIcon.contract.js';
import type { WebProps } from '../../types/WebAttributes.js';
import type { IconProps } from '../Icon/index.js';

export type { FramedIconContract } from './FramedIcon.contract.js';

/** The contract as the web renderer takes it, with the web attributes of an Icon. */
export type FramedIconProps = WebProps<FramedIconContract, HTMLElement> &
	Pick<IconProps, 'title' | 'onClick' | 'onKeyDown' | 'onMouseEnter'>;

export { default } from './FramedIcon.web.js';
