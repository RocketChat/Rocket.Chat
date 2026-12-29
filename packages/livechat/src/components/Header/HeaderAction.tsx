import type { ComponentChildren } from 'preact';

import { createClassName } from '../../helpers/createClassName';
import styles from './styles.module.scss';

export type HeaderActionProps = {
	children?: ComponentChildren;
	className?: string;
	onClick?: () => void;
};

const HeaderAction = ({ children, className = undefined, ...props }: HeaderActionProps) => (
	<button className={createClassName(styles, 'header__action', {}, [className])} {...props}>
		{children}
	</button>
);

export default HeaderAction;
