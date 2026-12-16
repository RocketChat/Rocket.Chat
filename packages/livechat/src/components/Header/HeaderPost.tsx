import type { ComponentChildren } from 'preact';

import { createClassName } from '../../helpers/createClassName';
import styles from './styles.module.scss';

export type HeaderPostProps = {
	children?: ComponentChildren;
	className?: string;
};

export const HeaderPost = ({ children, className = undefined, ...props }: HeaderPostProps) => (
	<div className={createClassName(styles, 'header__post', {}, [className])} {...props}>
		{children}
	</div>
);

export default HeaderPost;
