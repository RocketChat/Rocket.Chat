import type { ComponentChildren } from 'preact';

import { createClassName } from '../../helpers/createClassName';
import styles from './styles.module.scss';

export type HeaderContentProps = {
	children?: ComponentChildren;
	className?: string;
};

const HeaderContent = ({ children, className = undefined, ...props }: HeaderContentProps) => (
	<div className={createClassName(styles, 'header__content', {}, [className])} {...props}>
		{children}
	</div>
);

export default HeaderContent;
