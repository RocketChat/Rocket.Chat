import type { HTMLAttributes } from 'preact/compat';

import { createClassName } from '../../helpers/createClassName';
import styles from './styles.module.scss';

type GroupProps = {
	title?: string;
} & HTMLAttributes<HTMLDivElement>;

const MenuGroup = ({ children, title = '', ...props }: GroupProps) => (
	<div className={createClassName(styles, 'menu__group')} {...props}>
		{title && <div className={createClassName(styles, 'menu__group-title')}>{title}</div>}
		{children}
	</div>
);

export default MenuGroup;
