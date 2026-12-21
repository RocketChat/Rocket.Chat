import type { ComponentChildren } from 'preact';

import { createClassName } from '../../helpers/createClassName';
import styles from './styles.module.scss';

export type HeaderActionsProps = {
	children?: ComponentChildren;
	className?: string;
};

const HeaderActions = ({ children, className = undefined, ...props }: HeaderActionsProps) => (
	<nav className={createClassName(styles, 'header__actions', {}, [className])} {...props}>
		{children}
	</nav>
);

export default HeaderActions;
