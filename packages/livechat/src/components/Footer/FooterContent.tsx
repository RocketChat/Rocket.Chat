import type { ComponentChildren } from 'preact';

import { createClassName } from '../../helpers/createClassName';
import styles from './styles.module.scss';

export type FooterContentProps = {
	children: ComponentChildren;
	className?: string;
};

const FooterContent = ({ children, className, ...props }: FooterContentProps) => (
	<div className={createClassName(styles, 'footer__content', {}, [className])} {...props}>
		{children}
	</div>
);

export default FooterContent;
