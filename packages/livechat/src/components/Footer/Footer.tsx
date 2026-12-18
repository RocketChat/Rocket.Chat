import type { ComponentChildren } from 'preact';

import { createClassName } from '../../helpers/createClassName';
import styles from './styles.module.scss';

export type FooterProps = {
	children: ComponentChildren;
	className?: string;
};

const Footer = ({ children, className, ...props }: FooterProps) => (
	<footer className={createClassName(styles, 'footer', {}, [className])} {...props}>
		{children}
	</footer>
);

export default Footer;
